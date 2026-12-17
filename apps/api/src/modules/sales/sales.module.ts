import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';

/** Ca bán, đơn hàng (idempotent theo UUID của POS), thanh toán, hủy đơn; phát OrderCompleted qua outbox. */
@Module({
  imports: [InventoryModule],
  controllers: [SalesController],
  providers: [SalesService],
  exports: [SalesService],
})
export class SalesModule {}
