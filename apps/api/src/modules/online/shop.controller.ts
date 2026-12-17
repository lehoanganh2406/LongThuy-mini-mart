import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Inject } from '@nestjs/common';
import { z } from 'zod';
import { Public } from '../../common/auth';
import { ZodPipe } from '../../common/zod.pipe';
import { OnlineService } from './online.service';

const OrderBody = z.object({
  customer: z.object({
    name: z.string().trim().min(2, 'Nhập họ tên').max(100),
    phone: z.string().min(9).max(20),
    address: z.string().trim().max(300).optional(),
  }),
  fulfillment: z.enum(['delivery', 'pickup']),
  paymentMethod: z.enum(['cod', 'bank_transfer']),
  note: z.string().max(500).optional(),
  items: z
    .array(
      z.object({
        productId: z.uuid(),
        barcodeId: z.uuid().nullish(),
        quantity: z.number().positive().max(999),
      }),
    )
    .min(1, 'Giỏ hàng trống')
    .max(100),
});

/** API CÔNG KHAI cho website bán hàng — không cần đăng nhập. Không lộ giá vốn hay số tồn chính xác. */
@Public()
@Controller('shop/:tenant')
export class ShopController {
  constructor(@Inject(OnlineService) private readonly online: OnlineService) {}

  @Get()
  info(@Param('tenant') tenant: string) {
    return this.online.shopInfo(tenant);
  }

  @Get('stores/:storeId/catalog')
  catalog(@Param('tenant') tenant: string, @Param('storeId', ParseUUIDPipe) storeId: string) {
    return this.online.catalog(tenant, storeId);
  }

  @Post('stores/:storeId/orders')
  order(
    @Param('tenant') tenant: string,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Body(new ZodPipe(OrderBody)) body: z.infer<typeof OrderBody>,
  ) {
    return this.online.placeOrder(tenant, storeId, body);
  }

  @Get('orders/:code')
  track(@Param('tenant') tenant: string, @Param('code') code: string, @Query('phone') phone = '') {
    return this.online.track(tenant, code, phone);
  }
}
