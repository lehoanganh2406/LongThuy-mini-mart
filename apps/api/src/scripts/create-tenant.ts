/**
 * Tạo khách hàng mới (tenant + cửa hàng đầu tiên + tài khoản chủ).
 *   Dev:  pnpm --filter api tenant:create -- --code longthuy --name "Siêu thị Long Thủy" --store "Cửa hàng 1" --username 0901234567 --password '...'
 *   Prod: docker compose -f docker-compose.prod.yml --env-file .env.prod exec api node dist/scripts/create-tenant.js --code ... (như trên)
 */
import 'reflect-metadata';
import { parseArgs } from 'node:util';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../infra/database/schema';
import { hashPassword } from '../modules/iam/password';
import { isPgError, PG_UNIQUE_VIOLATION } from '../common/pg-errors';

try {
  process.loadEnvFile('../../.env');
} catch {
  /* dùng biến môi trường */
}

async function main() {
  const { values: a } = parseArgs({
    args: process.argv.slice(2).filter((x) => x !== '--'),
    options: {
      code: { type: 'string' }, name: { type: 'string' }, 'tax-code': { type: 'string' },
      store: { type: 'string', default: 'Cửa hàng 1' }, address: { type: 'string' },
      username: { type: 'string' }, password: { type: 'string' }, 'full-name': { type: 'string', default: 'Chủ cửa hàng' },
    },
  });
  if (!a.code || !a.name || !a.username || !a.password) {
    throw new Error('Cần --code, --name, --username, --password');
  }
  if (!/^[a-z0-9-]{3,32}$/.test(a.code)) throw new Error('--code: 3–32 ký tự a-z, 0-9, dấu gạch');
  if (a.password.length < 8) throw new Error('--password: tối thiểu 8 ký tự');

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema, casing: 'snake_case' });
  const result = await db.transaction(async (tx) => {
    const [tenant] = await tx.insert(schema.tenants).values({ code: a.code!, name: a.name!, taxCode: a['tax-code'] }).returning();
    const [store] = await tx.insert(schema.stores).values({ tenantId: tenant.id, name: a.store!, address: a.address }).returning();
    const [user] = await tx
      .insert(schema.users)
      .values({ tenantId: tenant.id, username: a.username!, fullName: a['full-name']!, passwordHash: await hashPassword(a.password!) })
      .returning();
    await tx.insert(schema.userStoreRoles).values({ userId: user.id, storeId: store.id, role: 'owner' });
    return { tenant, store };
  });
  await pool.end();
  console.log(`Đã tạo tenant "${result.tenant.code}", cửa hàng "${result.store.name}". Đăng nhập: ${a.code} / ${a.username}`);
}

main().catch((e) => {
  console.error(isPgError(e, PG_UNIQUE_VIOLATION) ? 'Mã tenant đã tồn tại' : (e as Error).message);
  process.exit(1);
});
