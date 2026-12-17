import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { DB, type Database, type Tx } from '../../infra/database/database.module';
import { auditLogs } from '../iam/iam.schema';
import { products } from '../catalog/catalog.schema';
import { lots, stockBalances, stockMovements } from './inventory.schema';
import { fromMilli, toMilli } from '../../common/quantity';
import type { AuthUser } from '../../common/auth';

type MovementType = (typeof stockMovements.$inferInsert)['type'];
type IssueType = Extract<MovementType, 'sale' | 'write_off' | 'supplier_return' | 'transfer_out' | 'adjustment'>;

/** Lô dùng khi bán âm mà sản phẩm chưa từng nhập kho (chưa nhập tồn đầu kỳ). */
export const UNKNOWN_LOT_CODE = '__UNKNOWN__';

export interface IssueItem {
  productId: string;
  /** Số lượng theo đơn vị cơ sở, dương. */
  quantity: string | number;
}

export interface Allocation {
  productId: string;
  lotId: string;
  /** Số lượng trừ khỏi lô (dương, đơn vị cơ sở). */
  quantity: string;
  unitCost: number;
}

export class InsufficientStockException extends ConflictException {
  constructor(
    readonly productId: string,
    readonly available: string,
    readonly requested: string,
  ) {
    super({ message: 'Không đủ tồn kho', code: 'INSUFFICIENT_STOCK', productId, available, requested });
  }
}

export interface IssueParams {
  tenantId: string;
  storeId: string;
  type: IssueType;
  items: IssueItem[];
  /**
   * false (mặc định): thiếu hàng → InsufficientStockException, không ghi gì.
   * true: ghi nhận cả phần thiếu (tồn âm) — dùng cho đơn bán OFFLINE đã xảy ra ngoài đời.
   */
  allowNegative?: boolean;
  refType?: string;
  refId?: string;
  note?: string;
  createdBy?: string;
  occurredAt?: Date;
}

@Injectable()
export class InventoryService {
  constructor(@Inject(DB) private readonly db: Database) {}

  // ---------------------------------------------------------------------------
  // Lõi: xuất kho theo FEFO (gọi BÊN TRONG transaction của nghiệp vụ: bán, hủy...)
  // ---------------------------------------------------------------------------

  /**
   * Trừ kho theo FEFO và ghi stock_movements. Phải chạy trong transaction `tx`.
   *
   * Chống bán quá tồn khi 2 quầy cùng bán món cuối:
   *  - SELECT ... FOR UPDATE khóa các dòng stock_balances của sản phẩm → quầy thứ hai
   *    phải chờ quầy thứ nhất commit, rồi đọc lại số tồn MỚI (READ COMMITTED re-check).
   *  - Khóa theo thứ tự product_id tăng dần → hai đơn chứa cùng các sản phẩm
   *    không bao giờ khóa chéo nhau (deadlock).
   */
  async issue(tx: Tx, p: IssueParams): Promise<Allocation[]> {
    // Gộp các dòng cùng sản phẩm, rồi sắp xếp theo product_id
    const wanted = new Map<string, number>();
    for (const item of p.items) {
      const m = toMilli(item.quantity);
      if (m <= 0) throw new BadRequestException('Số lượng xuất phải lớn hơn 0');
      wanted.set(item.productId, (wanted.get(item.productId) ?? 0) + m);
    }
    const productIds = [...wanted.keys()].sort();

    const allocations: Allocation[] = [];
    for (const productId of productIds) {
      allocations.push(...(await this.allocateProduct(tx, p, productId, wanted.get(productId)!)));
    }

    if (allocations.length > 0) {
      const occurredAt = p.occurredAt ?? new Date();
      await tx.insert(stockMovements).values(
        allocations.map((a) => ({
          tenantId: p.tenantId,
          storeId: p.storeId,
          productId: a.productId,
          lotId: a.lotId,
          type: p.type,
          quantity: fromMilli(-toMilli(a.quantity)),
          unitCost: a.unitCost,
          refType: p.refType,
          refId: p.refId,
          note: p.note,
          createdBy: p.createdBy,
          occurredAt,
        })),
      );
    }
    return allocations;
  }

  private async allocateProduct(tx: Tx, p: IssueParams, productId: string, wantedMilli: number) {
    const rows = await tx
      .select({ lotId: stockBalances.lotId, quantity: stockBalances.quantity, unitCost: lots.unitCost })
      .from(stockBalances)
      .innerJoin(lots, eq(lots.id, stockBalances.lotId))
      .where(and(eq(stockBalances.storeId, p.storeId), eq(stockBalances.productId, productId)))
      // FEFO: hết hạn trước xuất trước; không có hạn thì xếp sau, rồi theo ngày nhập (FIFO)
      .orderBy(sql`${lots.expiryDate} ASC NULLS LAST`, asc(lots.receivedAt), asc(lots.id))
      .for('update', { of: stockBalances });

    const result: Allocation[] = [];
    let remaining = wantedMilli;
    for (const row of rows) {
      if (remaining === 0) break;
      const available = toMilli(row.quantity);
      if (available <= 0) continue;
      const take = Math.min(available, remaining);
      result.push({ productId, lotId: row.lotId, quantity: fromMilli(take), unitCost: row.unitCost });
      remaining -= take;
    }

    if (remaining > 0) {
      if (!p.allowNegative) {
        const available = rows.reduce((s, r) => s + Math.max(0, toMilli(r.quantity)), 0);
        throw new InsufficientStockException(productId, fromMilli(available), fromMilli(wantedMilli));
      }
      // Ghi phần thiếu vào lô cuối cùng theo thứ tự FEFO (hoặc lô "không rõ" nếu chưa có lô nào)
      const target = rows.at(-1) ?? (await this.unknownLot(tx, p.tenantId, productId));
      const existing = result.find((a) => a.lotId === target.lotId);
      if (existing) existing.quantity = fromMilli(toMilli(existing.quantity) + remaining);
      else result.push({ productId, lotId: target.lotId, quantity: fromMilli(remaining), unitCost: target.unitCost });
    }
    return result;
  }

  private async unknownLot(tx: Tx, tenantId: string, productId: string) {
    const [found] = await tx
      .select({ lotId: lots.id, unitCost: lots.unitCost })
      .from(lots)
      .where(and(eq(lots.productId, productId), eq(lots.lotCode, UNKNOWN_LOT_CODE)))
      .limit(1);
    if (found) return found;
    // Giá vốn tạm = giá vốn lô gần nhất (nếu có), để báo cáo lãi không bị lệch quá xa
    const [last] = await tx
      .select({ unitCost: lots.unitCost })
      .from(lots)
      .where(eq(lots.productId, productId))
      .orderBy(desc(lots.receivedAt))
      .limit(1);
    const [created] = await tx
      .insert(lots)
      .values({ tenantId, productId, lotCode: UNKNOWN_LOT_CODE, unitCost: last?.unitCost ?? 0 })
      .returning({ lotId: lots.id, unitCost: lots.unitCost });
    return created;
  }

  /**
   * Hoàn kho cho một chứng từ đã xuất (vd. hủy đơn): ghi movement ngược dấu trên ĐÚNG các lô đã trừ.
   * Không sửa/xóa movement cũ — sổ kho chỉ ghi thêm.
   */
  async reverseIssue(
    tx: Tx,
    p: { tenantId: string; storeId: string; refType: string; refId: string; type: 'sale_return' | 'transfer_in'; note?: string; createdBy?: string; occurredAt?: Date },
  ) {
    const original = await tx
      .select()
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.tenantId, p.tenantId),
          eq(stockMovements.refType, p.refType),
          eq(stockMovements.refId, p.refId),
          sql`${stockMovements.quantity} < 0`,
        ),
      );
    if (original.length === 0) return 0;
    const now = p.occurredAt ?? new Date();
    await tx.insert(stockMovements).values(
      original.map((m) => ({
        tenantId: m.tenantId,
        storeId: m.storeId,
        productId: m.productId,
        lotId: m.lotId,
        type: p.type,
        quantity: fromMilli(-toMilli(m.quantity)),
        unitCost: m.unitCost,
        refType: p.refType,
        refId: p.refId,
        note: p.note,
        createdBy: p.createdBy,
        occurredAt: now,
      })),
    );
    return original.length;
  }

  /** Các sản phẩm đang tồn âm trong danh sách — để cảnh báo lệch kho sau khi bán. */
  async negativeProducts(tx: Tx, storeId: string, productIds: string[]) {
    if (productIds.length === 0) return [];
    const { rows } = await tx.execute<{ productId: string; quantity: string }>(sql`
      SELECT product_id AS "productId", SUM(quantity)::text AS quantity FROM stock_balances
      WHERE store_id = ${storeId} AND product_id IN (${sql.join(productIds.map((id) => sql`${id}`), sql`, `)})
      GROUP BY product_id HAVING SUM(quantity) < 0
    `);
    return rows;
  }

  /** Nhập kho vào một lô MỚI (phiếu nhập, tồn đầu kỳ). Trả về id lô. */
  async receive(
    tx: Tx,
    p: {
      tenantId: string;
      storeId: string;
      productId: string;
      quantity: string | number;
      unitCost: number;
      lotCode?: string | null;
      expiryDate?: string | null;
      type: Extract<MovementType, 'purchase_receipt' | 'adjustment' | 'transfer_in' | 'sale_return'>;
      refType?: string;
      refId?: string;
      note?: string;
      createdBy?: string;
      occurredAt?: Date;
    },
  ): Promise<string> {
    const occurredAt = p.occurredAt ?? new Date();
    const [lot] = await tx
      .insert(lots)
      .values({
        tenantId: p.tenantId,
        productId: p.productId,
        lotCode: p.lotCode ?? null,
        expiryDate: p.expiryDate ?? null,
        unitCost: p.unitCost,
        receivedAt: occurredAt,
      })
      .returning({ id: lots.id });
    await tx.insert(stockMovements).values({
      tenantId: p.tenantId,
      storeId: p.storeId,
      productId: p.productId,
      lotId: lot.id,
      type: p.type,
      quantity: fromMilli(toMilli(p.quantity)),
      unitCost: p.unitCost,
      refType: p.refType,
      refId: p.refId,
      note: p.note,
      createdBy: p.createdBy,
      occurredAt,
    });
    return lot.id;
  }

  // ---------------------------------------------------------------------------
  // Nghiệp vụ kho (gọi từ controller)
  // ---------------------------------------------------------------------------

  /** Hủy hàng hết hạn / hư hỏng từ MỘT LÔ CỤ THỂ (không theo FEFO). */
  async writeOff(user: AuthUser, storeId: string, body: { lotId: string; quantity: string | number; reason: string; occurredAt?: Date }) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .select({ quantity: stockBalances.quantity, productId: stockBalances.productId, unitCost: lots.unitCost })
        .from(stockBalances)
        .innerJoin(lots, eq(lots.id, stockBalances.lotId))
        .where(and(eq(stockBalances.storeId, storeId), eq(stockBalances.lotId, body.lotId), eq(lots.tenantId, user.tenantId)))
        .for('update', { of: stockBalances });
      if (!row) throw new NotFoundException('Lô không có trong kho cửa hàng này');

      const want = toMilli(body.quantity);
      if (want <= 0) throw new BadRequestException('Số lượng hủy phải lớn hơn 0');
      if (want > toMilli(row.quantity)) {
        throw new InsufficientStockException(row.productId, row.quantity, fromMilli(want));
      }

      await tx.insert(stockMovements).values({
        tenantId: user.tenantId,
        storeId,
        productId: row.productId,
        lotId: body.lotId,
        type: 'write_off',
        quantity: fromMilli(-want),
        unitCost: row.unitCost,
        note: body.reason,
        createdBy: user.userId,
        occurredAt: body.occurredAt ?? new Date(),
      });
      await tx.insert(auditLogs).values({
        tenantId: user.tenantId,
        storeId,
        userId: user.userId,
        ...(body.occurredAt && { occurredAt: body.occurredAt }),
        action: 'stock.write_off',
        entityType: 'lot',
        entityId: body.lotId,
        data: { quantity: fromMilli(want), reason: body.reason, valueAtCost: Math.round((want * row.unitCost) / 1000) },
      });
      return { lotId: body.lotId, writtenOff: fromMilli(want), remaining: fromMilli(toMilli(row.quantity) - want) };
    });
  }

  /**
   * Điều chỉnh kho có lý do (tồn đầu kỳ, sửa sai). Tăng → tạo lô mới; giảm → trừ theo FEFO.
   * Không bao giờ sửa dòng cũ — luôn ghi bút toán mới.
   */
  async adjust(
    user: AuthUser,
    storeId: string,
    body: { productId: string; quantity: number; reason: string; unitCost?: number; expiryDate?: string; lotCode?: string },
  ) {
    return this.db.transaction(async (tx) => {
      const product = await this.productOf(tx, user.tenantId, body.productId);
      const delta = toMilli(body.quantity);
      if (delta === 0) throw new BadRequestException('Số lượng điều chỉnh phải khác 0');

      let result: { lotId?: string; allocations?: Allocation[] };
      if (delta > 0) {
        if (product.tracksExpiry && !body.expiryDate) {
          throw new BadRequestException('Sản phẩm theo dõi hạn dùng: cần nhập expiryDate');
        }
        const lotId = await this.receive(tx, {
          tenantId: user.tenantId,
          storeId,
          productId: body.productId,
          quantity: body.quantity,
          unitCost: body.unitCost ?? 0,
          lotCode: body.lotCode,
          expiryDate: body.expiryDate,
          type: 'adjustment',
          note: body.reason,
          createdBy: user.userId,
        });
        result = { lotId };
      } else {
        const allocations = await this.issue(tx, {
          tenantId: user.tenantId,
          storeId,
          type: 'adjustment',
          items: [{ productId: body.productId, quantity: -body.quantity }],
          note: body.reason,
          createdBy: user.userId,
        });
        result = { allocations };
      }

      await tx.insert(auditLogs).values({
        tenantId: user.tenantId,
        storeId,
        userId: user.userId,
        action: 'stock.adjust',
        entityType: 'product',
        entityId: body.productId,
        data: { quantity: body.quantity, reason: body.reason },
      });
      return result;
    });
  }

  // ---------------------------------------------------------------------------
  // Truy vấn
  // ---------------------------------------------------------------------------

  /** Tồn theo sản phẩm tại cửa hàng. belowMin = chỉ lấy hàng dưới tồn tối thiểu (cần nhập). */
  async stock(tenantId: string, storeId: string, opts: { q?: string; belowMin?: boolean }) {
    const q = opts.q?.trim() ? `%${opts.q.trim()}%` : null;
    const { rows } = await this.db.execute(sql`
      SELECT p.id AS "productId", p.sku, p.name, p.base_unit AS "baseUnit", p.min_stock AS "minStock",
             COALESCE(s.quantity, 0)::numeric(14,3)::text AS quantity,
             s.nearest_expiry AS "nearestExpiry"
      FROM products p
      LEFT JOIN product_stock s ON s.product_id = p.id AND s.store_id = ${storeId}
      WHERE p.tenant_id = ${tenantId} AND p.is_active
        ${q ? sql`AND (p.name ILIKE ${q} OR p.sku ILIKE ${q})` : sql``}
        ${opts.belowMin ? sql`AND COALESCE(s.quantity, 0) <= p.min_stock` : sql``}
      ORDER BY p.name
      LIMIT 500
    `);
    return rows;
  }

  /** Chi tiết tồn theo lô của một sản phẩm (đúng thứ tự FEFO). */
  async lotsOf(tenantId: string, storeId: string, productId: string) {
    return this.db
      .select({
        lotId: lots.id,
        lotCode: lots.lotCode,
        expiryDate: lots.expiryDate,
        receivedAt: lots.receivedAt,
        unitCost: lots.unitCost,
        clearancePrice: lots.clearancePrice,
        quantity: stockBalances.quantity,
      })
      .from(stockBalances)
      .innerJoin(lots, eq(lots.id, stockBalances.lotId))
      .where(and(eq(stockBalances.storeId, storeId), eq(stockBalances.productId, productId), eq(lots.tenantId, tenantId)))
      .orderBy(sql`${lots.expiryDate} ASC NULLS LAST`, asc(lots.receivedAt));
  }

  /**
   * Hàng cận date / đã hết hạn còn tồn. Ngưỡng mỗi sản phẩm = products.near_expiry_days,
   * không đặt thì dùng defaultDays. Sắp theo số ngày còn lại tăng dần (âm = đã hết hạn).
   */
  async nearExpiry(tenantId: string, storeId: string, defaultDays = 7) {
    const { rows } = await this.db.execute(sql`
      SELECT p.id AS "productId", p.sku, p.name, l.id AS "lotId", l.lot_code AS "lotCode",
             l.expiry_date AS "expiryDate", (l.expiry_date - CURRENT_DATE) AS "daysLeft",
             b.quantity::text AS quantity, l.unit_cost AS "unitCost", l.clearance_price AS "clearancePrice",
             ROUND(b.quantity * l.unit_cost)::bigint AS "valueAtCost"
      FROM stock_balances b
      JOIN lots l ON l.id = b.lot_id
      JOIN products p ON p.id = b.product_id
      WHERE b.store_id = ${storeId} AND p.tenant_id = ${tenantId}
        AND b.quantity > 0 AND l.expiry_date IS NOT NULL
        AND l.expiry_date <= CURRENT_DATE + COALESCE(p.near_expiry_days, ${defaultDays})::int
      ORDER BY l.expiry_date, p.name
    `);
    return rows.map((r) => ({ ...r, daysLeft: Number(r.daysLeft), valueAtCost: Number(r.valueAtCost) }));
  }

  /** Lịch sử phát sinh kho (thẻ kho). */
  async movements(tenantId: string, storeId: string, opts: { productId?: string; limit?: number }) {
    return this.db
      .select()
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.tenantId, tenantId),
          eq(stockMovements.storeId, storeId),
          opts.productId ? eq(stockMovements.productId, opts.productId) : undefined,
        ),
      )
      .orderBy(desc(stockMovements.id))
      .limit(Math.min(opts.limit ?? 100, 500));
  }

  private async productOf(tx: Tx, tenantId: string, productId: string) {
    const [product] = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, productId), eq(products.tenantId, tenantId)));
    if (!product) throw new NotFoundException('Không tìm thấy sản phẩm');
    return product;
  }
}
