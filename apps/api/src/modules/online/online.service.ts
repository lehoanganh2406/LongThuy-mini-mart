import {
  BadRequestException, ConflictException, HttpException, HttpStatus, Inject, Injectable, NotFoundException,
} from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import { and, asc, desc, eq, gte, sql } from 'drizzle-orm';
import { DB, type Database } from '../../infra/database/database.module';
import { isPgError, PG_UNIQUE_VIOLATION } from '../../common/pg-errors';
import { fromMilli, lineAmount, toMilli } from '../../common/quantity';
import type { AuthUser } from '../../common/auth';
import { stores, tenants } from '../iam/iam.schema';
import { categories, productBarcodes } from '../catalog/catalog.schema';
import { SalesService } from '../sales/sales.service';
import { onlineOrderLines, onlineOrders } from './online.schema';

type Status = (typeof onlineOrders.$inferSelect)['status'];

/** Đơn giao hàng tối thiểu (miễn phí giao trong khu vực). */
export const MIN_DELIVERY_TOTAL = 50_000;
/** Chống spam: tối đa số đơn / số điện thoại / giờ. */
const MAX_ORDERS_PER_PHONE_PER_HOUR = 5;
/** Quầy ảo cho đơn online — đơn bán ghi vào ca của quầy này. */
export const WEB_DEVICE = 'WEB';

export interface ShopOrderInput {
  customer: { name: string; phone: string; address?: string };
  fulfillment: 'delivery' | 'pickup';
  paymentMethod: 'cod' | 'bank_transfer';
  note?: string;
  items: { productId: string; barcodeId?: string | null; quantity: number }[];
}

@Injectable()
export class OnlineService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(SalesService) private readonly sales: SalesService,
  ) {}

  // ================================================================ Phía khách (công khai)

  /** Xác định cửa hàng từ mã tenant + storeId; chỉ cửa hàng đang hoạt động. */
  async resolveStore(tenantCode: string, storeId?: string) {
    const rows = await this.db
      .select({ tenant: tenants, store: stores })
      .from(stores)
      .innerJoin(tenants, eq(tenants.id, stores.tenantId))
      .where(and(eq(tenants.code, tenantCode), eq(stores.isActive, true), storeId ? eq(stores.id, storeId) : undefined))
      .orderBy(asc(stores.createdAt));
    if (!rows.length) throw new NotFoundException('Không tìm thấy cửa hàng');
    return rows;
  }

  async shopInfo(tenantCode: string) {
    const rows = await this.resolveStore(tenantCode);
    return {
      name: rows[0].tenant.name,
      stores: rows.map((r) => ({ id: r.store.id, name: r.store.name, address: r.store.address, phone: r.store.phone })),
      minDeliveryTotal: MIN_DELIVERY_TOTAL,
    };
  }

  /**
   * Danh mục cho website: giá tại cửa hàng, còn hàng hay không (không lộ số tồn chính xác hay giá vốn),
   * độ bán chạy 14 ngày để xếp "Bán chạy".
   */
  async catalog(tenantCode: string, storeId: string) {
    const [{ tenant, store }] = await this.resolveStore(tenantCode, storeId);
    const { rows } = await this.db.execute<{
      id: string; sku: string; name: string; base_unit: string; price: string; sold_by_weight: boolean;
      image_url: string | null; category_id: string | null; category: string | null; stock: string; sold14: string;
    }>(sql`
      SELECT p.id, p.sku, p.name, p.base_unit, COALESCE(sp.sale_price, p.sale_price) AS price, p.sold_by_weight,
             p.image_url, c.id AS category_id, c.name AS category,
             COALESCE(ps.quantity, 0) AS stock,
             COALESCE((SELECT SUM(d.quantity) FROM daily_product_sales d
                       WHERE d.store_id = ${store.id} AND d.product_id = p.id AND d.day >= CURRENT_DATE - 14), 0) AS sold14
      FROM products p
      LEFT JOIN store_product_prices sp ON sp.product_id = p.id AND sp.store_id = ${store.id}
      LEFT JOIN categories c ON c.id = p.category_id
      LEFT JOIN product_stock ps ON ps.product_id = p.id AND ps.store_id = ${store.id}
      WHERE p.tenant_id = ${tenant.id} AND p.is_active
      ORDER BY p.name
    `);
    const packs = await this.db
      .select()
      .from(productBarcodes)
      .where(and(eq(productBarcodes.tenantId, tenant.id), sql`${productBarcodes.unitFactor} > 1`));
    const packsOf = new Map<string, typeof packs>();
    for (const p of packs) packsOf.set(p.productId, [...(packsOf.get(p.productId) ?? []), p]);

    const cats = await this.db
      .select({ id: categories.id, name: categories.name })
      .from(categories)
      .where(eq(categories.tenantId, tenant.id))
      .orderBy(asc(categories.name));

    const items = rows.map((r) => {
      const stock = Number(r.stock);
      const price = Number(r.price);
      return {
        id: r.id,
        sku: r.sku,
        name: r.name,
        unit: r.base_unit,
        price,
        soldByWeight: r.sold_by_weight,
        imageUrl: r.image_url,
        categoryId: r.category_id,
        category: r.category,
        inStock: stock > 0,
        lowStock: stock > 0 && stock <= 5,
        popularity: Number(r.sold14),
        packs: (packsOf.get(r.id) ?? [])
          .sort((a, b) => toMilli(a.unitFactor) - toMilli(b.unitFactor))
          .map((b) => ({
            barcodeId: b.id,
            unitName: b.unitName,
            unitFactor: Number(b.unitFactor),
            price: b.salePrice ?? Math.round((toMilli(b.unitFactor) * price) / 1000),
            inStock: stock >= Number(b.unitFactor),
          })),
      };
    });
    return { store: { id: store.id, name: store.name }, categories: cats, items };
  }

  /** Khách đặt hàng. Giá & tồn do server kiểm tra; đơn ở trạng thái "new" chờ cửa hàng xác nhận. */
  async placeOrder(tenantCode: string, storeId: string, input: ShopOrderInput) {
    const [{ tenant, store }] = await this.resolveStore(tenantCode, storeId);
    const phone = normalizePhone(input.customer.phone);
    if (input.fulfillment === 'delivery' && !input.customer.address?.trim()) {
      throw new BadRequestException('Giao hàng tận nơi cần địa chỉ');
    }

    const [{ n }] = (
      await this.db.execute<{ n: number }>(sql`
        SELECT COUNT(*)::int AS n FROM online_orders
        WHERE tenant_id = ${tenant.id} AND phone = ${phone} AND created_at > now() - interval '1 hour'
      `)
    ).rows;
    if (n >= MAX_ORDERS_PER_PHONE_PER_HOUR) {
      throw new HttpException('Số điện thoại này đặt quá nhiều đơn trong 1 giờ, vui lòng gọi cửa hàng', HttpStatus.TOO_MANY_REQUESTS);
    }

    // Giá & tồn hiện tại theo cửa hàng — KHÔNG tin giá client gửi
    const productIds = [...new Set(input.items.map((i) => i.productId))];
    const { rows: prows } = await this.db.execute<{
      id: string; name: string; base_unit: string; price: string; sold_by_weight: boolean; stock: string;
    }>(sql`
      SELECT p.id, p.name, p.base_unit, COALESCE(sp.sale_price, p.sale_price) AS price, p.sold_by_weight,
             COALESCE(ps.quantity, 0) AS stock
      FROM products p
      LEFT JOIN store_product_prices sp ON sp.product_id = p.id AND sp.store_id = ${store.id}
      LEFT JOIN product_stock ps ON ps.product_id = p.id AND ps.store_id = ${store.id}
      WHERE p.tenant_id = ${tenant.id} AND p.is_active
        AND p.id IN (${sql.join(productIds.map((id) => sql`${id}`), sql`, `)})
    `);
    const byId = new Map(prows.map((p) => [p.id, p]));
    const packIds = input.items.map((i) => i.barcodeId).filter((x): x is string => Boolean(x));
    const packs = packIds.length
      ? await this.db
          .select()
          .from(productBarcodes)
          .where(and(eq(productBarcodes.tenantId, tenant.id), sql`${productBarcodes.id} IN (${sql.join(packIds.map((id) => sql`${id}`), sql`, `)})`))
      : [];
    const packById = new Map(packs.map((b) => [b.id, b]));

    const wantedBase = new Map<string, number>();
    const lines = input.items.map((item, i) => {
      const p = byId.get(item.productId);
      if (!p) throw new BadRequestException('Có sản phẩm không còn bán, vui lòng tải lại trang');
      const pack = item.barcodeId ? packById.get(item.barcodeId) : undefined;
      if (item.barcodeId && (!pack || pack.productId !== p.id)) throw new BadRequestException('Quy cách sản phẩm không hợp lệ');
      if (!p.sold_by_weight && !Number.isInteger(item.quantity)) throw new BadRequestException(`${p.name}: số lượng phải là số nguyên`);
      const price = Number(p.price);
      const unitFactor = pack ? Number(pack.unitFactor) : 1;
      const unitPrice = pack ? (pack.salePrice ?? Math.round((toMilli(pack.unitFactor) * price) / 1000)) : price;
      const base = toMilli(item.quantity) * unitFactor;
      wantedBase.set(p.id, (wantedBase.get(p.id) ?? 0) + base);
      return {
        lineNo: i + 1,
        productId: p.id,
        barcodeId: pack?.id ?? null,
        name: p.name,
        unitName: pack?.unitName ?? p.base_unit,
        unitFactor: fromMilli(unitFactor * 1000),
        quantity: fromMilli(toMilli(item.quantity)),
        unitPrice,
        lineTotal: lineAmount(item.quantity, unitPrice),
      };
    });

    const short = [...wantedBase.entries()].filter(([id, m]) => m > toMilli(byId.get(id)!.stock));
    if (short.length) {
      throw new ConflictException({
        message: 'Một số sản phẩm không đủ hàng',
        code: 'OUT_OF_STOCK',
        items: short.map(([id]) => ({ productId: id, name: byId.get(id)!.name, available: Math.max(0, Number(byId.get(id)!.stock)) })),
      });
    }

    const total = lines.reduce((s, l) => s + l.lineTotal, 0);
    if (input.fulfillment === 'delivery' && total < MIN_DELIVERY_TOTAL) {
      throw new BadRequestException(`Đơn giao hàng tối thiểu ${MIN_DELIVERY_TOTAL.toLocaleString('vi-VN')}đ`);
    }

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = newCode();
      try {
        return await this.db.transaction(async (tx) => {
          const [order] = await tx
            .insert(onlineOrders)
            .values({
              tenantId: tenant.id,
              storeId: store.id,
              code,
              fulfillment: input.fulfillment,
              paymentMethod: input.paymentMethod,
              customerName: input.customer.name.trim(),
              phone,
              address: input.fulfillment === 'delivery' ? input.customer.address!.trim() : null,
              note: input.note?.trim() || null,
              total,
            })
            .returning();
          await tx.insert(onlineOrderLines).values(lines.map((l) => ({ ...l, onlineOrderId: order.id })));
          return { code: order.code, total, status: order.status, createdAt: order.createdAt };
        });
      } catch (e) {
        if (!isPgError(e, PG_UNIQUE_VIOLATION)) throw e; // trùng mã (rất hiếm) → sinh mã khác
      }
    }
    throw new ConflictException('Không tạo được mã đơn, vui lòng thử lại');
  }

  /** Tra cứu đơn: cần đúng số điện thoại đặt hàng (chống dò mã). */
  async track(tenantCode: string, code: string, phone: string) {
    const [{ tenant }] = await this.resolveStore(tenantCode);
    const [order] = await this.db
      .select({ o: onlineOrders, storeName: stores.name, storePhone: stores.phone })
      .from(onlineOrders)
      .innerJoin(stores, eq(stores.id, onlineOrders.storeId))
      .where(and(eq(onlineOrders.tenantId, tenant.id), eq(onlineOrders.code, code.trim().toUpperCase())));
    if (!order || order.o.phone !== normalizePhone(phone)) throw new NotFoundException('Không tìm thấy đơn với mã và số điện thoại này');
    const lines = await this.db
      .select()
      .from(onlineOrderLines)
      .where(eq(onlineOrderLines.onlineOrderId, order.o.id))
      .orderBy(asc(onlineOrderLines.lineNo));
    const o = order.o;
    return {
      code: o.code, status: o.status, fulfillment: o.fulfillment, paymentMethod: o.paymentMethod,
      customerName: o.customerName, address: o.address, note: o.note, total: o.total, cancelReason: o.cancelReason,
      createdAt: o.createdAt, confirmedAt: o.confirmedAt, completedAt: o.completedAt, cancelledAt: o.cancelledAt,
      store: { name: order.storeName, phone: order.storePhone },
      lines: lines.map((l) => ({ name: l.name, unitName: l.unitName, quantity: l.quantity, unitPrice: l.unitPrice, lineTotal: l.lineTotal })),
    };
  }

  // ================================================================ Phía cửa hàng

  list(tenantId: string, storeId: string, opts: { status?: Status; limit?: number }) {
    return this.db
      .select()
      .from(onlineOrders)
      .where(and(eq(onlineOrders.tenantId, tenantId), eq(onlineOrders.storeId, storeId), opts.status ? eq(onlineOrders.status, opts.status) : undefined))
      .orderBy(desc(onlineOrders.createdAt))
      .limit(Math.min(opts.limit ?? 100, 500));
  }

  async counts(tenantId: string, storeId: string) {
    const rows = await this.db
      .select({ status: onlineOrders.status, n: sql<number>`count(*)::int` })
      .from(onlineOrders)
      .where(and(eq(onlineOrders.tenantId, tenantId), eq(onlineOrders.storeId, storeId), gte(onlineOrders.createdAt, sql`now() - interval '30 days'`)))
      .groupBy(onlineOrders.status);
    return Object.fromEntries(rows.map((r) => [r.status, r.n]));
  }

  async get(tenantId: string, id: string) {
    const [o] = await this.db.select().from(onlineOrders).where(and(eq(onlineOrders.id, id), eq(onlineOrders.tenantId, tenantId)));
    if (!o) throw new NotFoundException('Không tìm thấy đơn online');
    const lines = await this.db.select().from(onlineOrderLines).where(eq(onlineOrderLines.onlineOrderId, id)).orderBy(asc(onlineOrderLines.lineNo));
    return { ...o, lines };
  }

  /**
   * Xác nhận = đã soạn hàng: ghi đơn bán thật (cùng id) → trừ kho FEFO, phát hành hóa đơn, vào báo cáo.
   * Idempotent: bấm hai lần / hai người cùng bấm → SalesService trả đơn đã có, không trừ kho lần hai.
   * Thiếu hàng → 409 INSUFFICIENT_STOCK (từ inventory); nhân viên có thể xác nhận "vẫn bán".
   */
  async confirm(user: AuthUser, id: string, opts: { allowNegativeStock?: boolean } = {}) {
    const o = await this.get(user.tenantId, id);
    if (o.status !== 'new') throw new ConflictException(`Đơn đang ở trạng thái "${o.status}"`);

    const shift = (await this.sales.currentShift(user.tenantId, o.storeId, WEB_DEVICE))
      ?? (await this.sales.openShift(user, o.storeId, { id: randomUUID(), deviceId: WEB_DEVICE, openingCash: 0 }));

    await this.sales.createOrder(user, o.storeId, {
      id: o.id,
      shiftId: shift.id,
      deviceId: WEB_DEVICE,
      orderNo: `WEB-${o.code}`,
      soldAt: new Date().toISOString(),
      lines: o.lines.map((l) => ({
        productId: l.productId,
        barcodeId: l.barcodeId,
        unitName: l.unitName,
        unitFactor: Number(l.unitFactor),
        quantity: Number(l.quantity),
        unitPrice: l.unitPrice,
        discount: 0,
      })),
      payments: [
        o.paymentMethod === 'cod'
          ? { method: 'cash', amount: o.total }
          : { method: 'bank_transfer', amount: o.total, reference: o.code },
      ],
      allowNegativeStock: opts.allowNegativeStock,
    });
    return this.transition(user, id, ['new'], 'confirmed', { salesOrderId: id, confirmedAt: new Date() });
  }

  async startDelivery(user: AuthUser, id: string) {
    const o = await this.get(user.tenantId, id);
    if (o.fulfillment !== 'delivery') throw new BadRequestException('Đơn đến lấy tại cửa hàng, không có bước giao hàng');
    return this.transition(user, id, ['confirmed'], 'delivering');
  }

  async complete(user: AuthUser, id: string) {
    return this.transition(user, id, ['confirmed', 'delivering'], 'completed', { completedAt: new Date() });
  }

  /** Hủy: nếu đã xác nhận thì hủy đơn bán (hoàn kho đúng lô, hóa đơn xử lý theo luồng hủy đơn). */
  async cancel(user: AuthUser, id: string, reason: string, assertAccess: (storeId: string) => Promise<unknown>) {
    const o = await this.get(user.tenantId, id);
    if (o.status === 'completed' || o.status === 'cancelled') throw new ConflictException(`Không thể hủy đơn đã ${o.status === 'completed' ? 'hoàn tất' : 'hủy'}`);
    if (o.salesOrderId) await this.sales.voidOrder(user, o.salesOrderId, `Hủy đơn online ${o.code}: ${reason}`, assertAccess);
    return this.transition(user, id, ['new', 'confirmed', 'delivering'], 'cancelled', { cancelReason: reason, cancelledAt: new Date() });
  }

  /** Chuyển trạng thái có điều kiện (UPDATE ... WHERE status IN (...)) — chống hai người thao tác chồng nhau. */
  private async transition(user: AuthUser, id: string, from: Status[], to: Status, extra: Partial<typeof onlineOrders.$inferInsert> = {}) {
    const [row] = await this.db
      .update(onlineOrders)
      .set({ ...extra, status: to, handledBy: user.userId, updatedAt: new Date() })
      .where(and(eq(onlineOrders.id, id), eq(onlineOrders.tenantId, user.tenantId), sql`${onlineOrders.status} IN (${sql.join(from.map((s) => sql`${s}`), sql`, `)})`))
      .returning();
    if (!row) throw new ConflictException('Đơn đã được người khác cập nhật, vui lòng tải lại');
    return row;
  }
}

/** Mã đơn 8 ký tự, bỏ các ký tự dễ nhầm (0/O, 1/I/L). */
function newCode() {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return 'OL' + [...randomBytes(6)].map((b) => alphabet[b % alphabet.length]).join('');
}

/** Chuẩn hóa số điện thoại VN: bỏ khoảng trắng/dấu, +84 → 0. */
export function normalizePhone(raw: string) {
  const digits = raw.replace(/[^\d+]/g, '').replace(/^\+84/, '0').replace(/^84(?=\d{9}$)/, '0');
  if (!/^0\d{9}$/.test(digits)) throw new BadRequestException('Số điện thoại không hợp lệ');
  return digits;
}
