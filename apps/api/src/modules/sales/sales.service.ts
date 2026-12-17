import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { DB, type Database } from '../../infra/database/database.module';
import { OutboxService } from '../../infra/outbox/outbox.service';
import { fromMilli, lineAmount, toMilli } from '../../common/quantity';
import type { AuthUser } from '../../common/auth';
import { auditLogs } from '../iam/iam.schema';
import { products } from '../catalog/catalog.schema';
import { InventoryService } from '../inventory/inventory.service';
import { orderLines, orders, payments, shifts } from './sales.schema';

export const ORDER_COMPLETED = 'OrderCompleted';
export const ORDER_VOIDED = 'OrderVoided';

export interface BuyerInput {
  name?: string;
  taxCode?: string;
  address?: string;
  email?: string;
  phone?: string;
}

export interface OrderInput {
  id: string; // UUID sinh ở POS
  shiftId: string;
  deviceId: string;
  orderNo: string;
  soldAt: string;
  lines: {
    productId: string;
    barcodeId?: string | null;
    unitName: string;
    unitFactor: number;
    quantity: number;
    unitPrice: number;
    discount?: number;
  }[];
  discountTotal?: number;
  payments: { method: 'cash' | 'bank_transfer' | 'card' | 'ewallet'; amount: number; tendered?: number | null; reference?: string | null }[];
  buyer?: BuyerInput | null;
  /** Đơn tạo lúc mất mạng, đồng bộ sau → luôn ghi nhận kể cả làm tồn âm. */
  offline?: boolean;
  /** Thu ngân đã xác nhận "vẫn bán" khi hệ thống báo thiếu hàng. */
  allowNegativeStock?: boolean;
}

export interface OrderCompletedPayload {
  orderId: string;
  tenantId: string;
  storeId: string;
  total: number;
  buyer: BuyerInput | null;
}

@Injectable()
export class SalesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(InventoryService) private readonly inventory: InventoryService,
    @Inject(OutboxService) private readonly outbox: OutboxService,
  ) {}

  // ---------------------------------------------------------------- Ca bán

  /** Mở ca — idempotent theo id do POS sinh. Mỗi quầy chỉ một ca mở. */
  async openShift(user: AuthUser, storeId: string, input: { id: string; deviceId: string; openingCash: number; openedAt?: string }) {
    const inserted = await this.db
      .insert(shifts)
      .values({
        id: input.id,
        tenantId: user.tenantId,
        storeId,
        deviceId: input.deviceId,
        userId: user.userId,
        openingCash: input.openingCash,
        openedAt: input.openedAt ? new Date(input.openedAt) : new Date(),
      })
      .onConflictDoNothing()
      .returning();
    if (inserted.length) return inserted[0];

    const [same] = await this.db.select().from(shifts).where(eq(shifts.id, input.id));
    if (same) {
      if (same.tenantId !== user.tenantId) throw new ForbiddenException();
      return same; // gửi lại → trả ca đã mở
    }
    const current = await this.currentShift(user.tenantId, storeId, input.deviceId);
    throw new ConflictException({ message: 'Quầy này đang có ca mở', code: 'SHIFT_ALREADY_OPEN', shift: current });
  }

  async currentShift(tenantId: string, storeId: string, deviceId: string) {
    const [row] = await this.db
      .select()
      .from(shifts)
      .where(and(eq(shifts.tenantId, tenantId), eq(shifts.storeId, storeId), eq(shifts.deviceId, deviceId), eq(shifts.status, 'open')));
    return row ?? null;
  }

  async getShift(tenantId: string, shiftId: string) {
    const [row] = await this.db.select().from(shifts).where(and(eq(shifts.id, shiftId), eq(shifts.tenantId, tenantId)));
    if (!row) throw new NotFoundException('Không tìm thấy ca');
    return row;
  }

  /** Tổng kết ca: doanh thu theo phương thức, tiền mặt dự kiến trong két. */
  async shiftSummary(tenantId: string, shiftId: string) {
    const shift = await this.getShift(tenantId, shiftId);
    const { rows } = await this.db.execute<{ method: string; amount: string; count: string }>(sql`
      SELECT p.method, SUM(p.amount)::text AS amount, COUNT(DISTINCT o.id)::text AS count
      FROM orders o JOIN payments p ON p.order_id = o.id
      WHERE o.shift_id = ${shiftId} AND o.status = 'completed'
      GROUP BY p.method
    `);
    const [counts] = (
      await this.db.execute<{ completed: string; voided: string; revenue: string }>(sql`
        SELECT COUNT(*) FILTER (WHERE status = 'completed')::text AS completed,
               COUNT(*) FILTER (WHERE status = 'voided')::text AS voided,
               COALESCE(SUM(total) FILTER (WHERE status = 'completed'), 0)::text AS revenue
        FROM orders WHERE shift_id = ${shiftId}
      `)
    ).rows;
    const byMethod = Object.fromEntries(rows.map((r) => [r.method, Number(r.amount)]));
    return {
      shift,
      orders: { completed: Number(counts.completed), voided: Number(counts.voided) },
      revenue: Number(counts.revenue),
      byMethod,
      expectedCash: shift.openingCash + (byMethod.cash ?? 0),
    };
  }

  /** Chốt ca: thu ngân nhập tiền đếm được; hệ thống tính tiền dự kiến và chênh lệch. */
  async closeShift(user: AuthUser, shiftId: string, input: { countedCash: number; note?: string; closedAt?: Date }) {
    const summary = await this.shiftSummary(user.tenantId, shiftId);
    return this.db.transaction(async (tx) => {
      const [locked] = await tx.select().from(shifts).where(eq(shifts.id, shiftId)).for('update');
      if (locked.status !== 'open') throw new ConflictException('Ca đã chốt');
      const [closed] = await tx
        .update(shifts)
        .set({ status: 'closed', closedAt: input.closedAt ?? new Date(), expectedCash: summary.expectedCash, countedCash: input.countedCash, note: input.note })
        .where(eq(shifts.id, shiftId))
        .returning();
      const difference = input.countedCash - summary.expectedCash;
      if (difference !== 0) {
        await tx.insert(auditLogs).values({
          tenantId: user.tenantId, storeId: closed.storeId, userId: user.userId,
          action: 'shift.cash_difference', entityType: 'shift', entityId: shiftId,
          data: { expected: summary.expectedCash, counted: input.countedCash, difference },
          ...(input.closedAt && { occurredAt: input.closedAt }),
        });
      }
      return { ...summary, shift: closed, difference };
    });
  }

  // ---------------------------------------------------------------- Đơn hàng

  /**
   * Ghi nhận đơn từ POS. IDEMPOTENT: gửi lại cùng id → trả đơn cũ, không trừ kho lần hai.
   * Trong MỘT transaction: đơn + dòng + thanh toán + trừ kho FEFO + sự kiện outbox.
   */
  async createOrder(user: AuthUser, storeId: string, input: OrderInput) {
    const computed = this.compute(input);

    const existing = await this.findOrder(input.id);
    if (existing) return this.duplicateResult(user, existing);

    try {
      return await this.db.transaction(async (tx) => {
        const [shift] = await tx.select().from(shifts).where(eq(shifts.id, input.shiftId));
        if (!shift || shift.tenantId !== user.tenantId || shift.storeId !== storeId) {
          throw new BadRequestException('Ca bán không hợp lệ cho cửa hàng này');
        }
        if (shift.status !== 'open' && !input.offline) throw new ConflictException('Ca đã chốt, không thể bán thêm');

        const productRows = await tx
          .select({ id: products.id, vatRate: products.vatRate })
          .from(products)
          .where(and(eq(products.tenantId, user.tenantId), inArray(products.id, [...new Set(input.lines.map((l) => l.productId))])));
        const vatOf = new Map(productRows.map((p) => [p.id, p.vatRate]));
        if (vatOf.size !== new Set(input.lines.map((l) => l.productId)).size) {
          throw new BadRequestException('Có sản phẩm không tồn tại');
        }

        const [order] = await tx
          .insert(orders)
          .values({
            id: input.id,
            tenantId: user.tenantId,
            storeId,
            shiftId: input.shiftId,
            deviceId: input.deviceId,
            orderNo: input.orderNo,
            subtotal: computed.subtotal,
            discountTotal: computed.discountTotal,
            total: computed.total,
            createdBy: user.userId,
            soldAt: new Date(input.soldAt),
          })
          .onConflictDoNothing({ target: orders.id })
          .returning();
        if (!order) return null; // request song song cùng id đã ghi trước → xử lý như bản trùng

        await tx.insert(orderLines).values(
          computed.lines.map((l, i) => ({
            orderId: order.id,
            lineNo: i + 1,
            productId: l.productId,
            barcodeId: l.barcodeId ?? null,
            unitName: l.unitName,
            unitFactor: fromMilli(toMilli(l.unitFactor)),
            quantity: fromMilli(toMilli(l.quantity)),
            baseQuantity: l.baseQuantity,
            unitPrice: l.unitPrice,
            discount: l.discount,
            vatRate: vatOf.get(l.productId) ?? null,
            lineTotal: l.lineTotal,
          })),
        );
        await tx.insert(payments).values(
          input.payments.map((p) => ({ orderId: order.id, method: p.method, amount: p.amount, tendered: p.tendered ?? null, reference: p.reference ?? null })),
        );

        await this.inventory.issue(tx, {
          tenantId: user.tenantId,
          storeId,
          type: 'sale',
          items: computed.lines.map((l) => ({ productId: l.productId, quantity: l.baseQuantity })),
          allowNegative: Boolean(input.offline || input.allowNegativeStock),
          refType: 'order',
          refId: order.id,
          createdBy: user.userId,
          occurredAt: order.soldAt,
        });

        if (input.allowNegativeStock && !input.offline) {
          await tx.insert(auditLogs).values({
            tenantId: user.tenantId, storeId, userId: user.userId,
            action: 'order.sell_over_stock', entityType: 'order', entityId: order.id, data: { orderNo: order.orderNo },
          });
        }

        const payload: OrderCompletedPayload = {
          orderId: order.id, tenantId: user.tenantId, storeId, total: order.total, buyer: input.buyer ?? null,
        };
        await this.outbox.add(tx, { aggregateType: 'order', aggregateId: order.id, eventType: ORDER_COMPLETED, payload });

        const negative = await this.inventory.negativeProducts(tx, storeId, [...vatOf.keys()]);
        return { order, duplicate: false, stockWarnings: negative };
      }).then(async (r) => r ?? this.duplicateResult(user, (await this.findOrder(input.id))!));
    } catch (e) {
      // Va chạm unique (store_id, order_no) với đơn KHÁC id → lỗi đánh số ở POS
      if ((e as { cause?: { constraint?: string } }).cause?.constraint === 'orders_store_id_order_no_index') {
        throw new ConflictException('Trùng số đơn với một đơn khác');
      }
      throw e;
    }
  }

  /** Tính tiền phía server (không tin tổng tiền client gửi). Đơn giá thì lấy theo POS — đó là giá đã bán. */
  compute(input: OrderInput) {
    const lines = input.lines.map((l) => {
      const discount = l.discount ?? 0;
      const gross = lineAmount(l.quantity, l.unitPrice);
      if (discount > gross) throw new BadRequestException('Giảm giá dòng lớn hơn thành tiền');
      return {
        ...l,
        discount,
        lineTotal: gross - discount,
        baseQuantity: fromMilli(Math.round((toMilli(l.quantity) * toMilli(l.unitFactor)) / 1000)),
      };
    });
    const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
    const discountTotal = input.discountTotal ?? 0;
    if (discountTotal > subtotal) throw new BadRequestException('Giảm giá đơn lớn hơn tổng tiền');
    const total = subtotal - discountTotal;
    const paid = input.payments.reduce((s, p) => s + p.amount, 0);
    if (paid !== total) {
      throw new BadRequestException({ message: 'Tổng thanh toán không khớp tổng đơn', code: 'PAYMENT_MISMATCH', total, paid });
    }
    for (const p of input.payments) {
      if (p.method === 'cash' && p.tendered != null && p.tendered < p.amount) {
        throw new BadRequestException('Tiền khách đưa ít hơn số tiền mặt');
      }
    }
    return { lines, subtotal, discountTotal, total };
  }

  /**
   * Hủy đơn: hoàn kho đúng lô đã trừ, phát sự kiện OrderVoided (invoicing xử lý hóa đơn).
   * `at`: thời điểm hủy thực tế (mặc định bây giờ) — dùng khi ghi nhận thao tác đã xảy ra trước đó.
   */
  async voidOrder(user: AuthUser, orderId: string, reason: string, assertAccess: (storeId: string) => Promise<unknown>, at?: Date) {
    return this.db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(orders)
        .where(and(eq(orders.id, orderId), eq(orders.tenantId, user.tenantId)))
        .for('update');
      if (!order) throw new NotFoundException('Không tìm thấy đơn');
      await assertAccess(order.storeId);
      if (order.status === 'voided') throw new ConflictException('Đơn đã hủy');

      const [voided] = await tx
        .update(orders)
        .set({ status: 'voided', voidedAt: at ?? new Date(), voidReason: reason })
        .where(eq(orders.id, orderId))
        .returning();
      await this.inventory.reverseIssue(tx, {
        tenantId: user.tenantId, storeId: order.storeId, refType: 'order', refId: orderId,
        type: 'sale_return', note: `Hủy đơn ${order.orderNo}: ${reason}`, createdBy: user.userId, occurredAt: at,
      });
      await tx.insert(auditLogs).values({
        tenantId: user.tenantId, storeId: order.storeId, userId: user.userId,
        action: 'order.void', entityType: 'order', entityId: orderId, data: { orderNo: order.orderNo, total: order.total, reason },
        ...(at && { occurredAt: at }),
      });
      await this.outbox.add(tx, {
        aggregateType: 'order', aggregateId: orderId, eventType: ORDER_VOIDED,
        payload: { orderId, tenantId: user.tenantId, storeId: order.storeId, reason },
      });
      return voided;
    });
  }

  async getOrder(tenantId: string, orderId: string) {
    const [order] = await this.db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.tenantId, tenantId)));
    if (!order) throw new NotFoundException('Không tìm thấy đơn');
    const [lines, pays] = await Promise.all([
      this.db
        .select({ line: orderLines, productName: products.name, sku: products.sku })
        .from(orderLines)
        .innerJoin(products, eq(products.id, orderLines.productId))
        .where(eq(orderLines.orderId, orderId))
        .orderBy(orderLines.lineNo),
      this.db.select().from(payments).where(eq(payments.orderId, orderId)),
    ]);
    return { ...order, lines: lines.map((l) => ({ ...l.line, productName: l.productName, sku: l.sku })), payments: pays };
  }

  listOrders(tenantId: string, storeId: string, opts: { from?: string; to?: string; shiftId?: string; limit?: number }) {
    return this.db
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.tenantId, tenantId),
          eq(orders.storeId, storeId),
          opts.from ? gte(orders.soldAt, new Date(opts.from)) : undefined,
          opts.to ? lt(orders.soldAt, new Date(opts.to)) : undefined,
          opts.shiftId ? eq(orders.shiftId, opts.shiftId) : undefined,
        ),
      )
      .orderBy(desc(orders.soldAt))
      .limit(Math.min(opts.limit ?? 100, 500));
  }

  private async findOrder(id: string) {
    const [row] = await this.db.select().from(orders).where(eq(orders.id, id));
    return row;
  }

  private duplicateResult(user: AuthUser, order: typeof orders.$inferSelect) {
    if (order.tenantId !== user.tenantId) throw new ForbiddenException();
    return { order, duplicate: true, stockWarnings: [] as { productId: string; quantity: string }[] };
  }
}

