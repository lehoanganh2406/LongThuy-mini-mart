import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../src/infra/database/schema';
import type { Database } from '../src/infra/database/database.module';
import { CatalogService } from '../src/modules/catalog/catalog.service';
import { InventoryService } from '../src/modules/inventory/inventory.service';
import { PurchasingService } from '../src/modules/purchasing/purchasing.service';

process.loadEnvFile(new URL('../../../.env', import.meta.url).pathname);

/**
 * Test tích hợp chạy trên PostgreSQL thật (docker compose). Mỗi test tạo tenant riêng
 * với mã ngẫu nhiên → các test cô lập nhau, không cần dọn dữ liệu.
 */
export function connect() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 20 });
  const db: Database = drizzle(pool, { schema, casing: 'snake_case' });
  return { pool, db };
}

export async function setup(db: Database) {
  const [tenant] = await db
    .insert(schema.tenants)
    .values({ code: `t-${randomUUID().slice(0, 8)}`, name: 'Test' })
    .returning();
  const [store] = await db.insert(schema.stores).values({ tenantId: tenant.id, name: 'CH test' }).returning();
  const [owner] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, username: 'owner', fullName: 'Owner', passwordHash: 'x' })
    .returning();
  await db.insert(schema.userStoreRoles).values({ userId: owner.id, storeId: store.id, role: 'owner' });

  const catalog = new CatalogService(db);
  const inventory = new InventoryService(db);
  const purchasing = new PurchasingService(db, inventory);
  const user = { userId: owner.id, tenantId: tenant.id };

  const product = (over: Partial<Parameters<CatalogService['create']>[1]> = {}) =>
    catalog.create(tenant.id, {
      sku: `SKU-${randomUUID().slice(0, 8)}`,
      name: 'SP test',
      baseUnit: 'cái',
      salePrice: 10000,
      ...over,
    });

  /** Nhập một lô vào kho. */
  const stockIn = (productId: string, quantity: number, opts: { expiryDate?: string; unitCost?: number } = {}) =>
    db.transaction((tx) =>
      inventory.receive(tx, {
        tenantId: tenant.id,
        storeId: store.id,
        productId,
        quantity,
        unitCost: opts.unitCost ?? 5000,
        expiryDate: opts.expiryDate,
        type: 'purchase_receipt',
      }),
    );

  const balance = async (productId: string) => {
    const { rows } = await db.execute<{ q: string | null }>(
      sql`SELECT SUM(quantity)::text AS q FROM stock_balances WHERE store_id = ${store.id} AND product_id = ${productId}`,
    );
    return Number(rows[0]?.q ?? 0);
  };

  const lotBalance = async (lotId: string) => {
    const [row] = await db
      .select({ q: schema.stockBalances.quantity })
      .from(schema.stockBalances)
      .where(and(eq(schema.stockBalances.storeId, store.id), eq(schema.stockBalances.lotId, lotId)));
    return Number(row?.q ?? 0);
  };

  return { tenant, store, user, catalog, inventory, purchasing, product, stockIn, balance, lotBalance };
}

export const daysFromNow = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
