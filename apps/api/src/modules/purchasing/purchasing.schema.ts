import { date, index, pgEnum, pgTable, smallint, text, timestamp, uniqueIndex, uuid, boolean } from 'drizzle-orm/pg-core';
import { stores, tenants, users } from '../iam/iam.schema';
import { money, products, qty } from '../catalog/catalog.schema';
import { lots } from '../inventory/inventory.schema';

export const suppliers = pgTable('suppliers', {
  id: uuid().primaryKey().defaultRandom(),
  tenantId: uuid().notNull().references(() => tenants.id),
  name: text().notNull(),
  phone: text(),
  taxCode: text(),
  note: text(),
  isActive: boolean().notNull().default(true),
});

export const receiptStatus = pgEnum('receipt_status', ['draft', 'posted', 'cancelled']);

/**
 * Phiếu nhập hàng. draft → sửa thoải mái; posted → sinh stock_movements và lots,
 * từ đó KHÔNG sửa nữa (sai thì làm phiếu điều chỉnh / trả hàng NCC).
 * Công nợ NCC = total_amount − paid_amount.
 */
export const purchaseReceipts = pgTable(
  'purchase_receipts',
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid().notNull().references(() => tenants.id),
    storeId: uuid().notNull().references(() => stores.id),
    supplierId: uuid().references(() => suppliers.id),
    code: text().notNull(), // PN-20261217-001
    status: receiptStatus().notNull().default('draft'),
    receivedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    totalAmount: money().notNull().default(0),
    paidAmount: money().notNull().default(0),
    note: text(),
    createdBy: uuid().references(() => users.id),
    postedAt: timestamp({ withTimezone: true }),
  },
  (t) => [uniqueIndex().on(t.tenantId, t.code), index().on(t.storeId, t.receivedAt)],
);

export const purchaseReceiptLines = pgTable(
  'purchase_receipt_lines',
  {
    id: uuid().primaryKey().defaultRandom(),
    receiptId: uuid().notNull().references(() => purchaseReceipts.id, { onDelete: 'cascade' }),
    lineNo: smallint().notNull(),
    productId: uuid().notNull().references(() => products.id),
    lotCode: text(), // số lô in trên bao bì (nếu có)
    expiryDate: date(), // bắt buộc nếu products.tracks_expiry — kiểm ở tầng service
    quantity: qty().notNull(), // theo đơn vị cơ sở
    unitCost: money().notNull(), // giá vốn / 1 đơn vị cơ sở
    lotId: uuid().references(() => lots.id), // gán khi phiếu được posted
  },
  (t) => [uniqueIndex().on(t.receiptId, t.lineNo)],
);
