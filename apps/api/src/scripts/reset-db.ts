/**
 * XÓA SẠCH database dev và chạy lại migration. Dùng: pnpm db:reset (tự seed sau đó).
 * Từ chối chạy khi NODE_ENV=production hoặc DB không phải localhost.
 */
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client } from 'pg';

try {
  process.loadEnvFile('../../.env');
} catch {
  /* dùng biến môi trường */
}

async function main() {
  const url = new URL(process.env.DATABASE_URL!);
  if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1'].includes(url.hostname)) {
    throw new Error(`Từ chối reset DB không phải local (${url.hostname}) hoặc môi trường production`);
  }
  const client = new Client({ connectionString: url.toString() });
  await client.connect();
  await client.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public; DROP SCHEMA IF EXISTS drizzle CASCADE;');
  await migrate(drizzle(client), { migrationsFolder: join(__dirname, '../../drizzle') });
  await client.end();
  console.log(`Đã reset DB ${url.pathname.slice(1)} và chạy migration`);
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
