import { Inject, Injectable, Logger } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module';
import { EventHandlerRegistry } from './event-handlers';
import { processedEvents } from './outbox.schema';
import type { OutboxEvent } from './outbox.service';

export interface DispatchJob {
  consumer: string;
  event: OutboxEvent;
}

/**
 * Phần logic thuần (không phụ thuộc BullMQ) — để test trực tiếp:
 *  - claimBatch: lấy sự kiện chưa publish, FOR UPDATE SKIP LOCKED (nhiều relay chạy song song an toàn)
 *  - handle: chạy handler + ghi processed_events trong 1 transaction (idempotent)
 */
@Injectable()
export class OutboxProcessor {
  private readonly logger = new Logger(OutboxProcessor.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(EventHandlerRegistry) private readonly registry: EventHandlerRegistry,
  ) {}

  /**
   * Lấy tối đa `limit` sự kiện chưa publish, gọi `publish` cho từng job, rồi đánh dấu published_at
   * — tất cả trong một transaction. Nếu publish lỗi → rollback, lần sau thử lại (at-least-once).
   */
  async relayBatch(publish: (jobs: DispatchJob[]) => Promise<void>, limit = 100): Promise<number> {
    return this.db.transaction(async (tx) => {
      const { rows } = await tx.execute<{
        id: string; event_type: string; aggregate_type: string; aggregate_id: string; payload: unknown;
      }>(sql`
        SELECT id, event_type, aggregate_type, aggregate_id, payload FROM outbox_events
        WHERE published_at IS NULL ORDER BY id LIMIT ${limit}
        FOR UPDATE SKIP LOCKED
      `);
      if (rows.length === 0) return 0;

      const jobs: DispatchJob[] = [];
      for (const r of rows) {
        const event: OutboxEvent = {
          id: Number(r.id), eventType: r.event_type, aggregateType: r.aggregate_type,
          aggregateId: r.aggregate_id, payload: r.payload,
        };
        for (const h of this.registry.forEvent(event.eventType)) jobs.push({ consumer: h.consumer, event });
      }
      if (jobs.length) await publish(jobs);

      const ids = rows.map((r) => Number(r.id));
      await tx.execute(sql`
        UPDATE outbox_events SET published_at = now(), attempts = attempts + 1
        WHERE id IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})
      `);
      return rows.length;
    });
  }

  /** Xử lý một job. Trả về false nếu đã xử lý trước đó (job trùng). */
  async handle(job: DispatchJob): Promise<boolean> {
    const handler = this.registry.get(job.consumer, job.event.eventType);
    if (!handler) {
      this.logger.warn(`Không có handler ${job.consumer}/${job.event.eventType}`);
      return false;
    }
    return this.db.transaction(async (tx) => {
      const inserted = await tx
        .insert(processedEvents)
        .values({ consumer: job.consumer, eventId: job.event.id })
        .onConflictDoNothing()
        .returning();
      if (inserted.length === 0) return false; // đã xử lý rồi → bỏ qua
      await handler.handle(tx, job.event);
      return true;
    });
  }
}
