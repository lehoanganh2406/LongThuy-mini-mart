import { bigint, date, index, pgEnum, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { stores, tenants, users } from '../iam/iam.schema';
import { money, products, qty } from '../catalog/catalog.schema';

/**
 * Lô hàng: mỗi dòng phiếu nhập sinh một lô (kể cả hàng không theo dõi hạn dùng —
 * khi đó expiry_date = null). Nhờ vậy giá vốn tính theo lô, xuất theo FEFO.
 */
export const lots = pgTable(
  'lots',
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid().notNull().references(() => tenants.id),
    productId: uuid().notNull().references(() => products.id),
    lotCode: text(),
    expiryDate: date(),
    unitCost: money().notNull(),
    clearancePrice: money(), // giá xả hàng cận date cho lô này; null = giá thường
    receivedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.productId, t.expiryDate)],
);

export const movementType = pgEnum('movement_type', [
  'purchase_receipt', // nhập hàng (+)
  'supplier_return', // trả hàng NCC (−)
  'sale', // bán (−)
  'sale_return', // khách trả (+)
  'adjustment', // điều chỉnh / tồn đầu kỳ (±)
  'stock_count', // chênh lệch kiểm kê (±)
  'write_off', // hủy hàng hết hạn, hư hỏng (−)
  'transfer_out', // chuyển kho đi (−)
  'transfer_in', // chuyển kho đến (+)
]);

/**
 * SỔ KHO — CHỈ GHI THÊM (append-only). Trigger trong DB chặn UPDATE/DELETE.
 * Sai thì ghi một bút toán bù, không sửa lịch sử.
 */
export const stockMovements = pgTable(
  'stock_movements',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    tenantId: uuid().notNull().references(() => tenants.id),
    storeId: uuid().notNull().references(() => stores.id),
    productId: uuid().notNull().references(() => products.id),
    lotId: uuid().notNull().references(() => lots.id),
    type: movementType().notNull(),
    quantity: qty().notNull(), // dương = nhập, âm = xuất (đơn vị cơ sở)
    unitCost: money().notNull(), // giá vốn tại thời điểm phát sinh (để tính lãi)
    refType: text(), // 'order' | 'purchase_receipt' | ...
    refId: uuid(),
    note: text(),
    createdBy: uuid().references(() => users.id),
    occurredAt: timestamp({ withTimezone: true }).notNull(), // lúc xảy ra thật (POS offline có thể đồng bộ trễ)
    recordedAt: timestamp({ withTimezone: true }).notNull().defaultNow(), // lúc server ghi nhận
  },
  (t) => [
    index().on(t.storeId, t.productId, t.occurredAt),
    index().on(t.refType, t.refId),
  ],
);

/**
 * Tồn hiện tại theo (cửa hàng, lô) — PROJECTION của stock_movements, chỉ do trigger cập nhật.
 * Dùng để: đọc tồn nhanh, khóa dòng (SELECT ... FOR UPDATE) khi bán, chọn lô FEFO.
 * Không có CHECK quantity >= 0: đơn bán offline đã xảy ra ngoài đời thì phải ghi nhận,
 * tồn âm là tín hiệu lệch kho cần xử lý — đơn online thì service chặn bán quá tồn.
 */
export const stockBalances = pgTable(
  'stock_balances',
  {
    storeId: uuid().notNull().references(() => stores.id),
    lotId: uuid().notNull().references(() => lots.id),
    productId: uuid().notNull().references(() => products.id),
    quantity: qty().notNull().default('0'),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.storeId, t.lotId] }), index().on(t.storeId, t.productId)],
);
