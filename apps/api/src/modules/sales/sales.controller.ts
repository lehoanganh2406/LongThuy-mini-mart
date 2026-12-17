import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { CurrentUser, type AuthUser } from '../../common/auth';
import { ZodPipe } from '../../common/zod.pipe';
import { StoreAccessService } from '../iam/store-access.service';
import { SalesService } from './sales.service';

const money = z.number().int().nonnegative();

const OpenShiftBody = z.object({
  id: z.uuid(),
  deviceId: z.string().min(1).max(64),
  openingCash: money.default(0),
  openedAt: z.iso.datetime({ offset: true }).optional(),
});

const CloseShiftBody = z.object({ countedCash: money, note: z.string().optional() });

const OrderBody = z.object({
  id: z.uuid(),
  shiftId: z.uuid(),
  deviceId: z.string().min(1).max(64),
  orderNo: z.string().min(1).max(64),
  soldAt: z.iso.datetime({ offset: true }),
  lines: z
    .array(
      z.object({
        productId: z.uuid(),
        barcodeId: z.uuid().nullish(),
        unitName: z.string().min(1),
        unitFactor: z.number().positive().default(1),
        quantity: z.number().positive(),
        unitPrice: money,
        discount: money.default(0),
      }),
    )
    .min(1)
    .max(500),
  discountTotal: money.default(0),
  payments: z
    .array(
      z.object({
        method: z.enum(['cash', 'bank_transfer', 'card', 'ewallet']),
        amount: z.number().int().positive(),
        tendered: money.nullish(),
        reference: z.string().max(128).nullish(),
      }),
    )
    .min(1),
  buyer: z
    .object({
      name: z.string().optional(),
      taxCode: z.string().optional(),
      address: z.string().optional(),
      email: z.email().optional(),
      phone: z.string().optional(),
    })
    .nullish(),
  offline: z.boolean().default(false),
  allowNegativeStock: z.boolean().default(false),
});

const VoidBody = z.object({ reason: z.string().min(3, 'Ghi rõ lý do hủy') });

@Controller()
export class SalesController {
  constructor(
    @Inject(SalesService) private readonly sales: SalesService,
    @Inject(StoreAccessService) private readonly access: StoreAccessService,
  ) {}

  // ---- Ca
  @Post('stores/:storeId/shifts')
  async openShift(
    @CurrentUser() user: AuthUser,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Body(new ZodPipe(OpenShiftBody)) body: z.infer<typeof OpenShiftBody>,
  ) {
    await this.access.assert(user, storeId, ['owner', 'manager', 'cashier']);
    return this.sales.openShift(user, storeId, body);
  }

  @Get('stores/:storeId/shifts/current')
  async currentShift(
    @CurrentUser() user: AuthUser,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Query('deviceId') deviceId: string,
  ) {
    await this.access.assert(user, storeId);
    return { shift: await this.sales.currentShift(user.tenantId, storeId, deviceId) };
  }

  @Get('shifts/:id/summary')
  async shiftSummary(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const summary = await this.sales.shiftSummary(user.tenantId, id);
    await this.access.assert(user, summary.shift.storeId);
    return summary;
  }

  @Post('shifts/:id/close')
  @HttpCode(200)
  async closeShift(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(CloseShiftBody)) body: z.infer<typeof CloseShiftBody>,
  ) {
    const shift = await this.sales.getShift(user.tenantId, id);
    await this.access.assert(user, shift.storeId, ['owner', 'manager', 'cashier']);
    return this.sales.closeShift(user, id, body);
  }

  // ---- Đơn
  /** POS gửi đơn (cả khi đồng bộ lại sau mất mạng). 201 = đơn mới, 200 = đơn đã có (gửi trùng). */
  @Post('stores/:storeId/orders')
  async createOrder(
    @CurrentUser() user: AuthUser,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Body(new ZodPipe(OrderBody)) body: z.infer<typeof OrderBody>,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.access.assert(user, storeId, ['owner', 'manager', 'cashier']);
    const result = await this.sales.createOrder(user, storeId, body);
    res.status(result.duplicate ? 200 : 201);
    return result;
  }

  @Get('stores/:storeId/orders')
  async listOrders(
    @CurrentUser() user: AuthUser,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('shiftId') shiftId?: string,
  ) {
    await this.access.assert(user, storeId);
    return this.sales.listOrders(user.tenantId, storeId, { from, to, shiftId });
  }

  @Get('orders/:id')
  async getOrder(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const order = await this.sales.getOrder(user.tenantId, id);
    await this.access.assert(user, order.storeId);
    return order;
  }

  @Post('orders/:id/void')
  @HttpCode(200)
  voidOrder(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(VoidBody)) body: z.infer<typeof VoidBody>,
  ) {
    return this.sales.voidOrder(user, id, body.reason, (storeId) => this.access.assert(user, storeId, ['owner', 'manager']));
  }
}
