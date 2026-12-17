/**
 * Chạy migration khi khởi động container production (drizzle-kit chỉ có ở môi trường dev).
 * node dist/scripts/migrate.js
 */
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client } from 'pg';

async function main() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  // Khóa advisory: nhiều container khởi động cùng lúc thì chỉ một cái chạy migration
  await client.query('SELECT pg_advisory_lock(727274)');
  try {
    await migrate(drizzle(client), { migrationsFolder: process.env.MIGRATIONS_DIR ?? join(__dirname, '../../drizzle') });
    console.log('Migration xong');
  } finally {
    await client.query('SELECT pg_advisory_unlock(727274)');
    await client.end();
  }
}

main().catch((e) => {
  console.error('Migration lỗi:', e);
  process.exit(1);
});
