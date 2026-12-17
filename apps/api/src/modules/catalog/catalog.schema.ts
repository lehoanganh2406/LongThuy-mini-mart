import {
  bigint, boolean, numeric, smallint, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid, type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { stores, tenants } from '../iam/iam.schema';

/**
 * Quy ước:
 * - Tiền: bigint VND (đồng không có số lẻ) — không dùng float.
 * - Số lượng: numeric(14,3) theo ĐƠN VỊ CƠ SỞ (chai, gói, kg) — hỗ trợ hàng cân ký.
 */
export const qty = () => numeric({ precision: 14, scale: 3 });
export const money = () => bigint({ mode: 'number' });

export const categories = pgTable('categories', {
  id: uuid().primaryKey().defaultRandom(),
  tenantId: uuid().notNull().references(() => tenants.id),
  name: text().notNull(),
  parentId: uuid().references((): AnyPgColumn => categories.id),
});

export const products = pgTable(
  'products',
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid().notNull().references(() => tenants.id),
    sku: text().notNull(),
    name: text().notNull(),
    categoryId: uuid().references(() => categories.id),
    baseUnit: text().notNull(), // đơn vị cơ sở: chai, gói, kg...
    salePrice: money().notNull(), // giá bán / 1 đơn vị cơ sở
    /** null = không chịu thuế GTGT trên hóa đơn (vd. hộ kinh doanh dùng hóa đơn bán hàng). */
    vatRate: numeric({ precision: 5, scale: 2 }),
    tracksExpiry: boolean().notNull().default(false), // bắt nhập hạn dùng khi nhập hàng
    soldByWeight: boolean().notNull().default(false), // bán theo cân (rau, thịt...)
    /** Mã hàng 5 số trong mã vạch cân EAN-13 (2x PPPPP WWWWW C) — tiền tố cấu hình ở tầng ứng dụng. */
    pluCode: text(),
    nearExpiryDays: smallint(), // cảnh báo cận date trước N ngày; null = theo mặc định cửa hàng
    leadTimeDays: smallint(), // số ngày NCC giao hàng — dùng cho gợi ý nhập
    imageUrl: text(), // ảnh hiển thị trên website bán hàng (tùy chọn)
    minStock: qty().notNull().default('0'), // tồn tối thiểu — dùng cho gợi ý nhập hàng
    isActive: boolean().notNull().default(true),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex().on(t.tenantId, t.sku), uniqueIndex().on(t.tenantId, t.pluCode)],
);

/**
 * Một sản phẩm có thể có nhiều mã vạch và nhiều quy cách:
 * lon (factor 1), lốc 6 (factor 6), thùng 24 (factor 24, giá thùng riêng).
 */
export const productBarcodes = pgTable(
  'product_barcodes',
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid().notNull().references(() => tenants.id),
    productId: uuid().notNull().references(() => products.id),
    barcode: text().notNull(),
    unitName: text().notNull(), // tên quy cách: lon, lốc, thùng
    unitFactor: qty().notNull().default('1'), // = bao nhiêu đơn vị cơ sở
    salePrice: money(), // giá riêng cho quy cách; null = factor × giá cơ sở
  },
  (t) => [uniqueIndex().on(t.tenantId, t.barcode)],
);

/** Giá bán riêng theo cửa hàng (chuỗi có thể bán giá khác nhau). Không có dòng = dùng products.sale_price. */
export const storeProductPrices = pgTable(
  'store_product_prices',
  {
    storeId: uuid().notNull().references(() => stores.id),
    productId: uuid().notNull().references(() => products.id),
    salePrice: money().notNull(),
  },
  (t) => [primaryKey({ columns: [t.storeId, t.productId] })],
);
