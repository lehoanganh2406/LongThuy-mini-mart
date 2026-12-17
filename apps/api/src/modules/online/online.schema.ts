import { index, pgEnum, pgTable, smallint, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { stores, tenants, users } from '../iam/iam.schema';
import { money, productBarcodes, products, qty } from '../catalog/catalog.schema';
import { orders } from '../sales/sales.schema';

/**
 * Đơn đặt qua website.
 *   new ──xác nhận──► confirmed ──(giao hàng)──► delivering ──► completed
 *    └──────────────── cancelled ◄────────────────┘
 * Khi XÁC NHẬN: tạo đơn bán thật (orders, cùng id) qua SalesService → trừ kho FEFO, hóa đơn điện tử, báo cáo.
 * Hủy sau khi xác nhận → hủy đơn bán (hoàn kho, xử lý hóa đơn).
 */
export const onlineOrderStatus = pgEnum('online_order_status', ['new', 'confirmed', 'delivering', 'completed', 'cancelled']);
export const fulfillmentType = pgEnum('fulfillment_type', ['delivery', 'pickup']);
export const onlinePaymentMethod = pgEnum('online_payment_method', ['cod', 'bank_transfer']);

export const onlineOrders = pgTable(
  'online_orders',
  {
    id: uuid().primaryKey().defaultRandom(), // = orders.id khi đã xác nhận
    tenantId: uuid().notNull().references(() => tenants.id),
    storeId: uuid().notNull().references(() => stores.id),
    code: text().notNull(), // mã khách dùng để tra cứu, vd. OL7K2M9Q
    status: onlineOrderStatus().notNull().default('new'),
    fulfillment: fulfillmentType().notNull(),
    paymentMethod: onlinePaymentMethod().notNull(),
    customerName: text().notNull(),
    phone: text().notNull(),
    address: text(), // bắt buộc khi giao hàng
    note: text(),
    total: money().notNull(),
    salesOrderId: uuid().references(() => orders.id),
    cancelReason: text(),
    handledBy: uuid().references(() => users.id),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    confirmedAt: timestamp({ withTimezone: true }),
    completedAt: timestamp({ withTimezone: true }),
    cancelledAt: timestamp({ withTimezone: true }),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex().on(t.tenantId, t.code),
    index().on(t.storeId, t.status, t.createdAt),
    index().on(t.phone, t.createdAt),
  ],
);

/** Dòng đơn — chụp lại tên & giá lúc đặt (giá do server tính, không tin client). */
export const onlineOrderLines = pgTable(
  'online_order_lines',
  {
    id: uuid().primaryKey().defaultRandom(),
    onlineOrderId: uuid().notNull().references(() => onlineOrders.id, { onDelete: 'cascade' }),
    lineNo: smallint().notNull(),
    productId: uuid().notNull().references(() => products.id),
    barcodeId: uuid().references(() => productBarcodes.id),
    name: text().notNull(),
    unitName: text().notNull(),
    unitFactor: qty().notNull().default('1'),
    quantity: qty().notNull(),
    unitPrice: money().notNull(),
    lineTotal: money().notNull(),
  },
  (t) => [uniqueIndex().on(t.onlineOrderId, t.lineNo)],
);
