import { Module } from '@nestjs/common';
import { SalesModule } from '../sales/sales.module';
import { OnlineOrdersController } from './online-orders.controller';
import { OnlineService } from './online.service';
import { ShopController } from './shop.controller';

/**
 * Bán hàng online: website cho khách (API công khai /shop) + cửa hàng xử lý đơn.
 * Đơn online khi xác nhận trở thành đơn bán thường → dùng lại toàn bộ kho / hóa đơn / báo cáo.
 */
@Module({
  imports: [SalesModule],
  controllers: [ShopController, OnlineOrdersController],
  providers: [OnlineService],
})
export class OnlineModule {}
