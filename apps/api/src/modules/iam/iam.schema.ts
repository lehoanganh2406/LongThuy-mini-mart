import { bigint, index, jsonb, boolean, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

/** Một khách hàng của phần mềm (chủ cửa hàng / chuỗi). Mọi dữ liệu nghiệp vụ đều gắn tenant_id. */
export const tenants = pgTable('tenants', {
  id: uuid().primaryKey().defaultRandom(),
  code: text().notNull().unique(), // mã đăng nhập, vd. 'longthuy'
  name: text().notNull(),
  taxCode: text(), // MST — dùng khi phát hành hóa đơn
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const stores = pgTable('stores', {
  id: uuid().primaryKey().defaultRandom(),
  tenantId: uuid().notNull().references(() => tenants.id),
  name: text().notNull(),
  address: text(),
  phone: text(),
  /** Mã địa điểm kinh doanh — hộ nhiều địa điểm dùng chung MST, phải ghi mã này trên hóa đơn (cần kiểm chứng văn bản gốc). */
  taxLocationCode: text(),
  isActive: boolean().notNull().default(true),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable(
  'users',
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid().notNull().references(() => tenants.id),
    username: text().notNull(), // thường là số điện thoại
    fullName: text().notNull(),
    passwordHash: text().notNull(),
    isActive: boolean().notNull().default(true),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex().on(t.tenantId, t.username)],
);

export const storeRole = pgEnum('store_role', ['owner', 'manager', 'cashier', 'stock_keeper']);

/** Phân quyền theo từng cửa hàng: một người có thể là quản lý ở cửa hàng A, thu ngân ở B. */
export const userStoreRoles = pgTable(
  'user_store_roles',
  {
    userId: uuid().notNull().references(() => users.id),
    storeId: uuid().notNull().references(() => stores.id),
    role: storeRole().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.storeId] })],
);

/**
 * Nhật ký thao tác nhạy cảm: hủy đơn, giảm giá tay, mở két, sửa giá, điều chỉnh kho...
 * Chống gian lận nội bộ — chủ cửa hàng xem được ai làm gì, lúc nào.
 */
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    tenantId: uuid().notNull().references(() => tenants.id),
    storeId: uuid().references(() => stores.id),
    userId: uuid().references(() => users.id),
    action: text().notNull(), // 'order.void' | 'price.override' | 'drawer.open' ...
    entityType: text(),
    entityId: text(),
    data: jsonb(),
    occurredAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.tenantId, t.occurredAt), index().on(t.entityType, t.entityId)],
);
