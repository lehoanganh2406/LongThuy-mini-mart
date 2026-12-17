/**
 * Chuẩn bị DB test riêng (<tên DB dev>_test): tạo nếu chưa có, chạy migration.
 * Test không bao giờ ghi vào DB dev → worker dev không xử lý dữ liệu test.
 */
import { Client } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

try {
  process.loadEnvFile(new URL('../../../.env', import.meta.url).pathname);
} catch {
  /* CI: dùng biến môi trường */
}

export function testDatabaseUrl() {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const url = new URL(process.env.DATABASE_URL!);
  url.pathname = `${url.pathname.slice(1)}_test`;
  return url.toString();
}

async function main() {
  const target = new URL(testDatabaseUrl());
  const dbName = target.pathname.slice(1);
  const admin = new URL(target);
  admin.pathname = '/postgres';

  const c = new Client({ connectionString: admin.toString() });
  await c.connect();
  const exists = await c.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
  if (exists.rowCount === 0) await c.query(`CREATE DATABASE "${dbName.replace(/"/g, '')}"`);
  await c.end();

  const client = new Client({ connectionString: target.toString() });
  await client.connect();
  await migrate(drizzle(client), { migrationsFolder: new URL('../drizzle', import.meta.url).pathname });
  await client.end();
  console.log(`DB test sẵn sàng: ${dbName}`);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop()!)) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
