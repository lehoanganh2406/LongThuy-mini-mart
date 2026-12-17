import { Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../../common/auth';
import { StoreAccessService } from '../iam/store-access.service';
import { ReportingService } from './reporting.service';

const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const defaultRange = (from?: string, to?: string) => ({
  from: from ?? isoDate(new Date(Date.now() - 6 * 86_400_000)),
  to: to ?? isoDate(new Date(Date.now() + 86_400_000)),
});

@Controller('stores/:storeId/reports')
export class ReportingController {
  constructor(
    @Inject(ReportingService) private readonly reporting: ReportingService,
    @Inject(StoreAccessService) private readonly access: StoreAccessService,
  ) {}

  @Get('dashboard')
  async dashboard(@CurrentUser() user: AuthUser, @Param('storeId', ParseUUIDPipe) storeId: string) {
    await this.access.assert(user, storeId, ['owner', 'manager']);
    return this.reporting.dashboard(user.tenantId, storeId);
  }

  @Get('sales')
  async sales(@CurrentUser() user: AuthUser, @Param('storeId', ParseUUIDPipe) storeId: string, @Query('from') from?: string, @Query('to') to?: string) {
    await this.access.assert(user, storeId, ['owner', 'manager']);
    const r = defaultRange(from, to);
    return this.reporting.sales(user.tenantId, storeId, r.from, r.to);
  }

  @Get('top-products')
  async top(@CurrentUser() user: AuthUser, @Param('storeId', ParseUUIDPipe) storeId: string, @Query('from') from?: string, @Query('to') to?: string) {
    await this.access.assert(user, storeId, ['owner', 'manager']);
    const r = defaultRange(from, to);
    return this.reporting.topProducts(user.tenantId, storeId, r.from, r.to);
  }

  @Get('reorder')
  async reorder(@CurrentUser() user: AuthUser, @Param('storeId', ParseUUIDPipe) storeId: string, @Query('coverDays') coverDays?: string) {
    await this.access.assert(user, storeId, ['owner', 'manager', 'stock_keeper']);
    return this.reporting.reorder(user.tenantId, storeId, { coverDays: coverDays ? Number(coverDays) : undefined });
  }

  @Get('clearance')
  async clearance(@CurrentUser() user: AuthUser, @Param('storeId', ParseUUIDPipe) storeId: string) {
    await this.access.assert(user, storeId, ['owner', 'manager', 'stock_keeper']);
    return this.reporting.clearance(user.tenantId, storeId);
  }

  @Post('refresh')
  @HttpCode(204)
  async refresh(@CurrentUser() user: AuthUser, @Param('storeId', ParseUUIDPipe) storeId: string) {
    await this.access.assert(user, storeId, ['owner', 'manager']);
    await this.reporting.refresh();
  }
}
