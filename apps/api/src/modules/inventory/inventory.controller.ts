import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, type AuthUser } from '../../common/auth';
import { ZodPipe } from '../../common/zod.pipe';
import { StoreAccessService } from '../iam/store-access.service';
import { InventoryService } from './inventory.service';

const WriteOffBody = z.object({
  lotId: z.uuid(),
  quantity: z.number().positive(),
  reason: z.string().min(3, 'Ghi rõ lý do hủy'),
});

const AdjustBody = z.object({
  productId: z.uuid(),
  quantity: z.number().refine((n) => n !== 0, 'Số lượng phải khác 0'),
  reason: z.string().min(3, 'Ghi rõ lý do điều chỉnh'),
  unitCost: z.number().int().nonnegative().optional(),
  expiryDate: z.iso.date().optional(),
  lotCode: z.string().optional(),
});

@Controller('stores/:storeId')
export class InventoryController {
  constructor(
    @Inject(InventoryService) private readonly inventory: InventoryService,
    @Inject(StoreAccessService) private readonly access: StoreAccessService,
  ) {}

  @Get('stock')
  async stock(
    @CurrentUser() user: AuthUser,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Query('q') q?: string,
    @Query('belowMin') belowMin?: string,
  ) {
    await this.access.assert(user, storeId);
    return this.inventory.stock(user.tenantId, storeId, { q, belowMin: belowMin === 'true' });
  }

  @Get('stock/near-expiry')
  async nearExpiry(
    @CurrentUser() user: AuthUser,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Query('days') days?: string,
  ) {
    await this.access.assert(user, storeId);
    return this.inventory.nearExpiry(user.tenantId, storeId, days ? Number(days) : undefined);
  }

  @Get('stock/movements')
  async movements(
    @CurrentUser() user: AuthUser,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Query('productId') productId?: string,
    @Query('limit') limit?: string,
  ) {
    await this.access.assert(user, storeId, ['owner', 'manager', 'stock_keeper']);
    return this.inventory.movements(user.tenantId, storeId, { productId, limit: limit ? Number(limit) : undefined });
  }

  @Get('products/:productId/lots')
  async lots(
    @CurrentUser() user: AuthUser,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    await this.access.assert(user, storeId);
    return this.inventory.lotsOf(user.tenantId, storeId, productId);
  }

  @Post('stock/write-offs')
  async writeOff(
    @CurrentUser() user: AuthUser,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Body(new ZodPipe(WriteOffBody)) body: z.infer<typeof WriteOffBody>,
  ) {
    await this.access.assert(user, storeId, ['owner', 'manager', 'stock_keeper']);
    return this.inventory.writeOff(user, storeId, body);
  }

  @Post('stock/adjustments')
  async adjust(
    @CurrentUser() user: AuthUser,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Body(new ZodPipe(AdjustBody)) body: z.infer<typeof AdjustBody>,
  ) {
    await this.access.assert(user, storeId, ['owner', 'manager']);
    return this.inventory.adjust(user, storeId, body);
  }
}
