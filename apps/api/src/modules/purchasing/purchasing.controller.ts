import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, type AuthUser } from '../../common/auth';
import { ZodPipe } from '../../common/zod.pipe';
import { StoreAccessService } from '../iam/store-access.service';
import { PurchasingService } from './purchasing.service';

const SupplierBody = z.object({
  name: z.string().min(1),
  phone: z.string().optional(),
  taxCode: z.string().optional(),
  note: z.string().optional(),
});

const ReceiptBody = z.object({
  supplierId: z.uuid().nullish(),
  code: z.string().min(1).optional(),
  note: z.string().optional(),
  receivedAt: z.iso.datetime({ offset: true }).optional(),
  lines: z
    .array(
      z.object({
        productId: z.uuid(),
        quantity: z.number().positive(),
        unitCost: z.number().int().nonnegative(),
        lotCode: z.string().nullish(),
        expiryDate: z.iso.date().nullish(),
      }),
    )
    .min(1),
});

const RECEIVERS = ['owner', 'manager', 'stock_keeper'] as const;

@Controller()
export class PurchasingController {
  constructor(
    @Inject(PurchasingService) private readonly purchasing: PurchasingService,
    @Inject(StoreAccessService) private readonly access: StoreAccessService,
  ) {}

  @Get('suppliers')
  listSuppliers(@CurrentUser() user: AuthUser) {
    return this.purchasing.listSuppliers(user.tenantId);
  }

  @Post('suppliers')
  async createSupplier(@CurrentUser() user: AuthUser, @Body(new ZodPipe(SupplierBody)) body: z.infer<typeof SupplierBody>) {
    await this.access.assertAnyStore(user, [...RECEIVERS]);
    return this.purchasing.createSupplier(user.tenantId, body);
  }

  @Get('stores/:storeId/purchase-receipts')
  async list(@CurrentUser() user: AuthUser, @Param('storeId', ParseUUIDPipe) storeId: string) {
    await this.access.assert(user, storeId, [...RECEIVERS]);
    return this.purchasing.listReceipts(user.tenantId, storeId);
  }

  @Post('stores/:storeId/purchase-receipts')
  async create(
    @CurrentUser() user: AuthUser,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Body(new ZodPipe(ReceiptBody)) body: z.infer<typeof ReceiptBody>,
  ) {
    await this.access.assert(user, storeId, [...RECEIVERS]);
    return this.purchasing.createReceipt(user, storeId, body);
  }

  @Get('purchase-receipts/:id')
  async get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const receipt = await this.purchasing.getReceipt(user.tenantId, id);
    await this.access.assert(user, receipt.storeId, [...RECEIVERS]);
    return receipt;
  }

  @Post('purchase-receipts/:id/post')
  post(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.purchasing.postReceipt(user, id, (storeId) => this.access.assert(user, storeId, [...RECEIVERS]));
  }

  @Post('purchase-receipts/:id/cancel')
  cancel(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.purchasing.cancelReceipt(user, id, (storeId) => this.access.assert(user, storeId, [...RECEIVERS]));
  }
}
