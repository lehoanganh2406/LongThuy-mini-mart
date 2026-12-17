import { sql } from 'drizzle-orm';
import { bigint, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Transactional outbox: module ghi sự kiện CÙNG transaction với dữ liệu nghiệp vụ.
 * Relay đọc các dòng chưa publish (FOR UPDATE SKIP LOCKED) → đẩy job BullMQ → set published_at.
 * Giao nhận "ít nhất một lần", nên consumer phải idempotent (xem processed_events).
 */
export const outboxEvents = pgTable(
  'outbox_events',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    aggregateType: text().notNull(), // 'order'
    aggregateId: uuid().notNull(),
    eventType: text().notNull(), // 'OrderCompleted'
    payload: jsonb().notNull(),
    occurredAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    publishedAt: timestamp({ withTimezone: true }),
    attempts: integer().notNull().default(0),
    lastError: text(),
  },
  (t) => [index('outbox_unpublished_idx').on(t.id).where(sql`${t.publishedAt} IS NULL`)],
);

/** Consumer ghi lại sự kiện đã xử lý → nhận trùng thì bỏ qua. */
export const processedEvents = pgTable(
  'processed_events',
  {
    consumer: text().notNull(), // 'invoicing' | 'reporting' ...
    eventId: bigint({ mode: 'number' }).notNull(),
    processedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.consumer, t.eventId] })],
);
