import { Global, Module } from '@nestjs/common';
import { EventHandlerRegistry } from './event-handlers';
import { OutboxProcessor } from './outbox.processor';
import { OutboxRelay } from './outbox.relay';
import { OutboxService } from './outbox.service';

/**
 * Transactional outbox: sales ghi OrderCompleted vào outbox_events cùng transaction với đơn;
 * relay đẩy sang BullMQ; các module (invoicing...) đăng ký handler qua EventHandlerRegistry.
 */
@Global()
@Module({
  providers: [OutboxService, EventHandlerRegistry, OutboxProcessor, OutboxRelay],
  exports: [OutboxService, EventHandlerRegistry],
})
export class OutboxModule {}
