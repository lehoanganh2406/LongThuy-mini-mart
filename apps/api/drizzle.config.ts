import { defineConfig } from 'drizzle-kit';
// Node ≥ 20.12 đọc .env sẵn, không cần dotenv
try {
  process.loadEnvFile('../../.env');
} catch {
  /* CI / Docker: biến môi trường được truyền trực tiếp */
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/**/*.schema.ts',
  out: './drizzle',
  casing: 'snake_case',
  dbCredentials: { url: process.env.DATABASE_URL! },
  strict: true,
});
