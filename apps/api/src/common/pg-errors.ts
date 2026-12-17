/** Mã lỗi PostgreSQL hay gặp — https://www.postgresql.org/docs/current/errcodes-appendix.html */
export const PG_UNIQUE_VIOLATION = '23505';

export function isPgError(e: unknown, code: string): boolean {
  // Drizzle bọc lỗi pg trong DrizzleQueryError (cause)
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === code || err?.cause?.code === code;
}
