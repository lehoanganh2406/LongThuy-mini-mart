import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, type AuthUser } from '../../common/auth';
import { ZodPipe } from '../../common/zod.pipe';
import { StoreAccessService } from '../iam/store-access.service';
import { OnlineService } from './online.service';
import { onlineOrderStatus } from './online.schema';

const HANDLERS = ['owner', 'manager', 'cashier'] as const;
const ConfirmBody = z.object({ allowNegativeStock: z.boolean().default(false) });
const CancelBody = z.object({ reason: z.string().min(3, 'Ghi rõ lý do hủy') });

/** Cửa hàng xử lý đơn online. */
@Controller()
export class OnlineOrdersController {
  constructor(
    @Inject(OnlineService) private readonly online: OnlineService,
    @Inject(StoreAccessService) private readonly access: StoreAccessService,
  ) {}

  @Get('stores/:storeId/online-orders')
  async list(@CurrentUser() user: AuthUser, @Param('storeId', ParseUUIDPipe) storeId: string, @Query('status') status?: string) {
    await this.access.assert(user, storeId, [...HANDLERS]);
    const s = z.enum(onlineOrderStatus.enumValues).optional().parse(status || undefined);
    return this.online.list(user.tenantId, storeId, { status: s });
  }

  @Get('stores/:storeId/online-orders/counts')
  async counts(@CurrentUser() user: AuthUser, @Param('storeId', ParseUUIDPipe) storeId: string) {
    await this.access.assert(user, storeId);
    return this.online.counts(user.tenantId, storeId);
  }

  @Get('online-orders/:id')
  async get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const o = await this.online.get(user.tenantId, id);
    await this.access.assert(user, o.storeId, [...HANDLERS]);
    return o;
  }

  @Post('online-orders/:id/confirm')
  @HttpCode(200)
  async confirm(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(ConfirmBody)) body: z.infer<typeof ConfirmBody>,
  ) {
    await this.assertOn(user, id);
    return this.online.confirm(user, id, body);
  }

  @Post('online-orders/:id/deliver')
  @HttpCode(200)
  async deliver(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.assertOn(user, id);
    return this.online.startDelivery(user, id);
  }

  @Post('online-orders/:id/complete')
  @HttpCode(200)
  async complete(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.assertOn(user, id);
    return this.online.complete(user, id);
  }

  @Post('online-orders/:id/cancel')
  @HttpCode(200)
  async cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(CancelBody)) body: z.infer<typeof CancelBody>,
  ) {
    await this.assertOn(user, id);
    // Hủy đơn đã ghi nhận bán = hủy đơn bán → cần quyền quản lý (như hủy đơn ở quầy)
    return this.online.cancel(user, id, body.reason, (storeId) => this.access.assert(user, storeId, ['owner', 'manager']));
  }

  private async assertOn(user: AuthUser, id: string) {
    const o = await this.online.get(user.tenantId, id);
    await this.access.assert(user, o.storeId, [...HANDLERS]);
  }
}
