import { Injectable } from '@nestjs/common';
import type { Tx } from '../database/database.module';
import type { OutboxEvent } from './outbox.service';

export interface EventHandler {
  /** Tên consumer — cùng với event id tạo khóa idempotent trong processed_events. */
  consumer: string;
  eventType: string;
  /** Chạy trong transaction cùng với việc đánh dấu đã xử lý → xử lý đúng một lần về mặt dữ liệu. */
  handle(tx: Tx, event: OutboxEvent): Promise<void>;
}

/** Module đăng ký handler ở onModuleInit: registry.register({...}). */
@Injectable()
export class EventHandlerRegistry {
  private readonly handlers: EventHandler[] = [];

  register(handler: EventHandler) {
    this.handlers.push(handler);
  }

  forEvent(eventType: string) {
    return this.handlers.filter((h) => h.eventType === eventType);
  }

  get(consumer: string, eventType: string) {
    return this.handlers.find((h) => h.consumer === consumer && h.eventType === eventType);
  }
}
