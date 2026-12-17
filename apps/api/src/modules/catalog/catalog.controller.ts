import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, type AuthUser } from '../../common/auth';
import { ZodPipe } from '../../common/zod.pipe';
import { StoreAccessService } from '../iam/store-access.service';
import { CatalogService } from './catalog.service';

const money = z.number().int().nonnegative();

const BarcodeBody = z.object({
  barcode: z.string().min(1).max(64),
  unitName: z.string().min(1),
  unitFactor: z.number().positive().default(1),
  salePrice: money.nullish(),
});

const ProductFields = {
  sku: z.string().min(1).max(64),
  name: z.string().min(1).max(255),
  baseUnit: z.string().min(1),
  salePrice: money,
  vatRate: z.number().min(0).max(100).nullish(),
  tracksExpiry: z.boolean().optional(),
  soldByWeight: z.boolean().optional(),
  minStock: z.number().nonnegative().optional(),
  pluCode: z.string().regex(/^\d{5}$/, 'PLU gồm 5 chữ số').nullish(),
  nearExpiryDays: z.number().int().min(0).max(365).nullish(),
  leadTimeDays: z.number().int().min(0).max(365).nullish(),
  categoryId: z.uuid().nullish(),
  imageUrl: z.union([z.url(), z.string().regex(/^\/api\/media\/[\w./-]+$/)]).pipe(z.string().max(1000)).nullish(),
};

const CreateProductBody = z.object({ ...ProductFields, barcodes: z.array(BarcodeBody).default([]) });
const UpdateProductBody = z.object(ProductFields).partial().extend({ isActive: z.boolean().optional() });
const StorePriceBody = z.object({ salePrice: money });
const CategoryBody = z.object({ name: z.string().min(1).max(100) });

const CATALOG_EDITORS = ['owner', 'manager'] as const;

@Controller()
export class CatalogController {
  constructor(
    @Inject(CatalogService) private readonly catalog: CatalogService,
    @Inject(StoreAccessService) private readonly access: StoreAccessService,
  ) {}

  @Get('categories')
  categories(@CurrentUser() user: AuthUser) {
    return this.catalog.categories(user.tenantId);
  }

  @Post('categories')
  async createCategory(@CurrentUser() user: AuthUser, @Body(new ZodPipe(CategoryBody)) body: z.infer<typeof CategoryBody>) {
    await this.access.assertAnyStore(user, [...CATALOG_EDITORS]);
    return this.catalog.createCategory(user.tenantId, body.name);
  }

  @Get('products')
  list(
    @CurrentUser() user: AuthUser,
    @Query('q') q?: string,
    @Query('categoryId') categoryId?: string,
    @Query('needsPhoto') needsPhoto?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const cat = categoryId ? z.uuid().parse(categoryId) : undefined;
    return this.catalog.list(user.tenantId, { q, categoryId: cat, needsPhoto: needsPhoto === 'true', limit: limit ? Number(limit) : undefined, offset: offset ? Number(offset) : undefined });
  }

  @Get('products/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.get(user.tenantId, id);
  }

  @Post('products')
  async create(@CurrentUser() user: AuthUser, @Body(new ZodPipe(CreateProductBody)) body: z.infer<typeof CreateProductBody>) {
    await this.access.assertAnyStore(user, [...CATALOG_EDITORS]);
    return this.catalog.create(user.tenantId, body);
  }

  @Patch('products/:id')
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(UpdateProductBody)) body: z.infer<typeof UpdateProductBody>,
  ) {
    await this.access.assertAnyStore(user, [...CATALOG_EDITORS]);
    return this.catalog.update(user.tenantId, id, body);
  }

  @Post('products/:id/barcodes')
  async addBarcode(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(BarcodeBody)) body: z.infer<typeof BarcodeBody>,
  ) {
    await this.access.assertAnyStore(user, [...CATALOG_EDITORS]);
    return this.catalog.addBarcode(user.tenantId, id, body);
  }

  /** Danh mục cho POS chạy offline (cache IndexedDB). */
  @Get('stores/:storeId/pos/catalog')
  async posCatalog(@CurrentUser() user: AuthUser, @Param('storeId', ParseUUIDPipe) storeId: string) {
    await this.access.assert(user, storeId);
    return this.catalog.posCatalog(user.tenantId, storeId);
  }

  /** POS quét mã: trả về sản phẩm, quy cách, giá áp dụng tại cửa hàng. */
  @Get('stores/:storeId/scan/:code')
  async scan(
    @CurrentUser() user: AuthUser,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('code') code: string,
  ) {
    await this.access.assert(user, storeId);
    return this.catalog.scan(user.tenantId, storeId, code);
  }

  @Put('stores/:storeId/products/:productId/price')
  async setStorePrice(
    @CurrentUser() user: AuthUser,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body(new ZodPipe(StorePriceBody)) body: z.infer<typeof StorePriceBody>,
  ) {
    await this.access.assert(user, storeId, [...CATALOG_EDITORS]);
    return this.catalog.setStorePrice(user.tenantId, storeId, productId, body.salePrice);
  }
}
