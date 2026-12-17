/**
 * Gắn ảnh minh họa (src/scripts/data/images) cho sản phẩm mẫu theo SKU.
 *   - Dùng trong seed, và chạy riêng: pnpm images:apply  (gắn cho tenant "demo" hiện có, không seed lại)
 *   - KHÔNG ghi đè ảnh chủ cửa hàng đã tải lên: chỉ cập nhật sản phẩm chưa có ảnh hoặc đang dùng ảnh minh họa.
 */
import { copyFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { and, eq, inArray, isNull, like, or } from 'drizzle-orm';
import * as schema from '../infra/database/schema';
import type { Database } from '../infra/database/database.module';
import { MEDIA_DIR, MEDIA_URL_PREFIX } from '../modules/media/media.service';
import { IMAGE_BY_SKU } from './data/catalog-images';

export const CATALOG_IMAGE_DIR = join(__dirname, 'data/images');

export async function attachCatalogImages(db: Database, tenantId: string) {
  const target = join(MEDIA_DIR, tenantId, 'catalog');
  await mkdir(target, { recursive: true });
  const byKey = new Map<string, string[]>();
  let missingFiles = 0;
  for (const [sku, key] of Object.entries(IMAGE_BY_SKU)) {
    const file = join(CATALOG_IMAGE_DIR, `${key}.jpg`);
    if (!existsSync(file)) {
      missingFiles++;
      continue;
    }
    byKey.set(key, [...(byKey.get(key) ?? []), sku]);
  }
  let updated = 0;
  for (const [key, skus] of byKey) {
    await copyFile(join(CATALOG_IMAGE_DIR, `${key}.jpg`), join(target, `${key}.jpg`));
    const rows = await db
      .update(schema.products)
      .set({ imageUrl: `${MEDIA_URL_PREFIX}/${tenantId}/catalog/${key}.jpg`, updatedAt: new Date() })
      .where(
        and(
          eq(schema.products.tenantId, tenantId),
          inArray(schema.products.sku, skus),
          or(isNull(schema.products.imageUrl), like(schema.products.imageUrl, '%/catalog/%')),
        ),
      )
      .returning({ id: schema.products.id });
    updated += rows.length;
  }
  return { images: byKey.size, updated, skusWithoutImageFile: missingFiles };
}

// Chạy trực tiếp: gắn ảnh cho tenant "demo"
if (require.main === module) {
  void (async () => {
    try {
      process.loadEnvFile('../../.env');
    } catch {
      /* dùng biến môi trường */
    }
    const { drizzle } = await import('drizzle-orm/node-postgres');
    const { Pool } = await import('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const db: Database = drizzle(pool, { schema, casing: 'snake_case' });
    const code = process.argv.find((a) => a.startsWith('--tenant='))?.slice(9) ?? 'demo';
    const [tenant] = await db.select().from(schema.tenants).where(eq(schema.tenants.code, code));
    if (!tenant) throw new Error(`Không có tenant "${code}"`);
    console.log(await attachCatalogImages(db, tenant.id));
    await pool.end();
  })().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
