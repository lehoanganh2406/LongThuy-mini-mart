import { sql } from 'drizzle-orm';
import { index, numeric, pgEnum, pgTable, smallint, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { stores, tenants, users } from '../iam/iam.schema';
import { money, productBarcodes, products, qty } from '../catalog/catalog.schema';

export const shiftStatus = pgEnum('shift_status', ['open', 'closed']);

/** Ca bán. ID sinh ở client (POS mở ca được cả khi offline). */
export const shifts = pgTable(
  'shifts',
  {
    id: uuid().primaryKey(),
    tenantId: uuid().notNull().references(() => tenants.id),
    storeId: uuid().notNull().references(() => stores.id),
    deviceId: text().notNull(), // mã quầy / máy POS
    userId: uuid().notNull().references(() => users.id),
    status: shiftStatus().notNull().default('open'),
    openedAt: timestamp({ withTimezone: true }).notNull(),
    closedAt: timestamp({ withTimezone: true }),
    openingCash: money().notNull().default(0), // tiền đầu ca
    expectedCash: money(), // hệ thống tính khi đóng ca
    countedCash: money(), // thu ngân đếm thực tế → chênh lệch = counted − expected
    note: text(),
  },
  (t) => [
    // mỗi quầy chỉ có 1 ca đang mở
    uniqueIndex('shifts_one_open_per_device').on(t.storeId, t.deviceId).where(sql`${t.status} = 'open'`),
  ],
);

export const orderStatus = pgEnum('order_status', ['completed', 'voided']);

/**
 * Đơn hàng. id = UUID SINH Ở CLIENT → đồng bộ lại bao nhiêu lần cũng không trùng
 * (INSERT ... ON CONFLICT (id) DO NOTHING). Khi ghi đơn, cùng transaction ghi
 * stock_movements và sự kiện OrderCompleted vào outbox_events.
 */
export const orders = pgTable(
  'orders',
  {
    id: uuid().primaryKey(),
    tenantId: uuid().notNull().references(() => tenants.id),
    storeId: uuid().notNull().references(() => stores.id),
    shiftId: uuid().notNull().references(() => shifts.id),
    deviceId: text().notNull(),
    orderNo: text().notNull(), // số đơn dễ đọc, sinh ở client: Q1-20261217-0042
    status: orderStatus().notNull().default('completed'),
    subtotal: money().notNull(),
    discountTotal: money().notNull().default(0),
    total: money().notNull(),
    createdBy: uuid().references(() => users.id),
    soldAt: timestamp({ withTimezone: true }).notNull(), // giờ bán theo máy POS
    receivedAt: timestamp({ withTimezone: true }).notNull().defaultNow(), // giờ server nhận (≠ soldAt nếu offline)
    voidedAt: timestamp({ withTimezone: true }),
    voidReason: text(),
  },
  (t) => [uniqueIndex().on(t.storeId, t.orderNo), index().on(t.storeId, t.soldAt)],
);

export const orderLines = pgTable(
  'order_lines',
  {
    id: uuid().primaryKey().defaultRandom(),
    orderId: uuid().notNull().references(() => orders.id, { onDelete: 'cascade' }),
    lineNo: smallint().notNull(),
    productId: uuid().notNull().references(() => products.id),
    barcodeId: uuid().references(() => productBarcodes.id), // quy cách đã quét
    unitName: text().notNull(),
    unitFactor: qty().notNull().default('1'),
    quantity: qty().notNull(), // theo quy cách bán (2 thùng)
    baseQuantity: qty().notNull(), // = quantity × unit_factor (48 lon) — dùng trừ kho
    unitPrice: money().notNull(),
    discount: money().notNull().default(0),
    vatRate: numeric({ precision: 5, scale: 2 }), // chụp lại tại thời điểm bán
    lineTotal: money().notNull(),
  },
  (t) => [uniqueIndex().on(t.orderId, t.lineNo)],
);

export const paymentMethod = pgEnum('payment_method', ['cash', 'bank_transfer', 'card', 'ewallet']);

export const payments = pgTable('payments', {
  id: uuid().primaryKey().defaultRandom(),
  orderId: uuid().notNull().references(() => orders.id, { onDelete: 'cascade' }),
  method: paymentMethod().notNull(),
  amount: money().notNull(), // số tiền tính vào đơn
  tendered: money(), // khách đưa (tiền mặt) → tiền thối = tendered − amount
  reference: text(), // mã giao dịch chuyển khoản
});
