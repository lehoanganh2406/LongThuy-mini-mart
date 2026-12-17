import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, type AuthUser } from '../../common/auth';
import { ZodPipe } from '../../common/zod.pipe';
import { StoreAccessService } from '../iam/store-access.service';
import { InvoicingService } from './invoicing.service';
import { invoiceStatus } from './invoicing.schema';

const BuyerBody = z.object({
  name: z.string().optional(),
  taxCode: z.string().optional(),
  address: z.string().optional(),
  email: z.email().optional(),
  phone: z.string().optional(),
});

@Controller()
export class InvoicingController {
  constructor(
    @Inject(InvoicingService) private readonly invoicing: InvoicingService,
    @Inject(StoreAccessService) private readonly access: StoreAccessService,
  ) {}

  @Get('stores/:storeId/invoices')
  async list(
    @CurrentUser() user: AuthUser,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Query('status') status?: string,
  ) {
    await this.access.assert(user, storeId, ['owner', 'manager']);
    const s = z.enum(invoiceStatus.enumValues).optional().parse(status || undefined);
    return this.invoicing.list(user.tenantId, storeId, { status: s });
  }

  @Get('stores/:storeId/invoices/counts')
  async counts(@CurrentUser() user: AuthUser, @Param('storeId', ParseUUIDPipe) storeId: string) {
    await this.access.assert(user, storeId);
    return this.invoicing.counts(user.tenantId, storeId);
  }

  @Get('invoices/:id')
  async get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const inv = await this.invoicing.get(user.tenantId, id);
    await this.access.assert(user, inv.storeId, ['owner', 'manager']);
    return inv;
  }

  @Get('orders/:orderId/invoices')
  forOrder(@CurrentUser() user: AuthUser, @Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.invoicing.forOrder(user.tenantId, orderId);
  }

  @Post('invoices/:id/retry')
  @HttpCode(200)
  async retry(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const inv = await this.invoicing.get(user.tenantId, id);
    await this.access.assert(user, inv.storeId, ['owner', 'manager']);
    return this.invoicing.retry(user.tenantId, id);
  }

  @Put('invoices/:id/buyer')
  async buyer(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(BuyerBody)) body: z.infer<typeof BuyerBody>,
  ) {
    const inv = await this.invoicing.get(user.tenantId, id);
    await this.access.assert(user, inv.storeId, ['owner', 'manager', 'cashier']);
    return this.invoicing.updateBuyer(user.tenantId, id, body);
  }
}
