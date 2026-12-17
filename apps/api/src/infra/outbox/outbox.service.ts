import { Injectable } from '@nestjs/common';
import type { Tx } from '../database/database.module';
import { outboxEvents } from './outbox.schema';

export interface OutboxEvent<T = unknown> {
  id: number;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  payload: T;
}

/** Ghi sự kiện vào outbox — BẮT BUỘC dùng chung transaction `tx` với dữ liệu nghiệp vụ. */
@Injectable()
export class OutboxService {
  async add(tx: Tx, e: { aggregateType: string; aggregateId: string; eventType: string; payload: unknown }) {
    const [row] = await tx.insert(outboxEvents).values(e).returning({ id: outboxEvents.id });
    return row.id;
  }
}
