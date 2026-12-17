import { Module } from '@nestjs/common';

/**
 * Outbox relay (tuần 7–8): đọc bảng outbox trong PostgreSQL (được ghi cùng
 * transaction với đơn hàng) và đẩy job sang BullMQ cho inventory,
 * invoicing, reporting.
 */
@Module({})
export class OutboxModule {}
