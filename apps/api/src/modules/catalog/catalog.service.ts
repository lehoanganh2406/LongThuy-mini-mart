import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, ilike, or, sql } from 'drizzle-orm';
import { DB, type Database } from '../../infra/database/database.module';
import { isPgError, PG_UNIQUE_VIOLATION } from '../../common/pg-errors';
import { fromMilli, toMilli } from '../../common/quantity';
import { categories, productBarcodes, products, storeProductPrices } from './catalog.schema';
import { parseScaleBarcode } from './scale-barcode';

export interface BarcodeInput {
  barcode: string;
  unitName: string;
  unitFactor?: number;
  salePrice?: number | null;
}

export interface ProductInput {
  sku: string;
  name: string;
  baseUnit: string;
  salePrice: number;
  vatRate?: number | null;
  tracksExpiry?: boolean;
  soldByWeight?: boolean;
  minStock?: number;
  pluCode?: string | null;
  nearExpiryDays?: number | null;
  leadTimeDays?: number | null;
  categoryId?: string | null;
  imageUrl?: string | null;
  barcodes?: BarcodeInput[];
}

/** Kết quả quét mã ở POS: đủ để thêm một dòng vào giỏ hàng. */
export interface ScanResult {
  productId: string;
  sku: string;
  name: string;
  barcodeId: string | null;
  unitName: string;
  unitFactor: string;
  unitPrice: number;
  /** Có khi quét mã cân: số lượng (kg) đọc từ mã. */
  quantity?: string;
  /** Có khi mã cân ghi thành tiền. */
  lineTotal?: number;
  vatRate: string | null;
  tracksExpiry: boolean;
}

@Injectable()
export class CatalogService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async create(tenantId: string, input: ProductInput) {
    try {
      return await this.db.transaction(async (tx) => {
        const { barcodes = [], ...p } = input;
        const [product] = await tx
          .insert(products)
          .values({
            ...p,
            tenantId,
            vatRate: p.vatRate == null ? null : String(p.vatRate),
            minStock: fromMilli(toMilli(p.minStock ?? 0)),
          })
          .returning();
        const codes = barcodes.length
          ? await tx
              .insert(productBarcodes)
              .values(barcodes.map((b) => this.barcodeRow(tenantId, product.id, b)))
              .returning()
          : [];
        return { ...product, barcodes: codes };
      });
    } catch (e) {
      throw this.mapUnique(e);
    }
  }

  async update(tenantId: string, id: string, input: Partial<Omit<ProductInput, 'barcodes'>> & { isActive?: boolean }) {
    const { vatRate, minStock, ...rest } = input;
    const values = {
      ...rest,
      ...(vatRate !== undefined && { vatRate: vatRate == null ? null : String(vatRate) }),
      ...(minStock !== undefined && { minStock: fromMilli(toMilli(minStock)) }),
      updatedAt: new Date(),
    };
    try {
      const [row] = await this.db
        .update(products)
        .set(values)
        .where(and(eq(products.id, id), eq(products.tenantId, tenantId)))
        .returning();
      if (!row) throw new NotFoundException('Không tìm thấy sản phẩm');
      return row;
    } catch (e) {
      throw this.mapUnique(e);
    }
  }

  async addBarcode(tenantId: string, productId: string, input: BarcodeInput) {
    await this.get(tenantId, productId);
    try {
      const [row] = await this.db.insert(productBarcodes).values(this.barcodeRow(tenantId, productId, input)).returning();
      return row;
    } catch (e) {
      throw this.mapUnique(e);
    }
  }

  async setStorePrice(tenantId: string, storeId: string, productId: string, salePrice: number) {
    await this.get(tenantId, productId);
    await this.db
      .insert(storeProductPrices)
      .values({ storeId, productId, salePrice })
      .onConflictDoUpdate({ target: [storeProductPrices.storeId, storeProductPrices.productId], set: { salePrice } });
    return { storeId, productId, salePrice };
  }

  /** Nhóm hàng kèm số sản phẩm đang bán. */
  categories(tenantId: string) {
    return this.db
      .select({
        id: categories.id,
        name: categories.name,
        productCount: sql<number>`count(${products.id}) filter (where ${products.isActive})::int`,
      })
      .from(categories)
      .leftJoin(products, eq(products.categoryId, categories.id))
      .where(eq(categories.tenantId, tenantId))
      .groupBy(categories.id)
      .orderBy(asc(categories.name));
  }

  async createCategory(tenantId: string, name: string) {
    const [row] = await this.db.insert(categories).values({ tenantId, name }).returning();
    return row;
  }

  /** needsPhoto: chưa có ảnh hoặc mới có ảnh minh họa (thư mục catalog/) — danh sách cần đi chụp. */
  list(tenantId: string, opts: { q?: string; categoryId?: string; needsPhoto?: boolean; limit?: number; offset?: number }) {
    const q = opts.q?.trim();
    return this.db
      .select()
      .from(products)
      .where(
        and(
          eq(products.tenantId, tenantId),
          q ? or(ilike(products.name, `%${q}%`), ilike(products.sku, `%${q}%`)) : undefined,
          opts.categoryId ? eq(products.categoryId, opts.categoryId) : undefined,
          opts.needsPhoto ? sql`(${products.imageUrl} IS NULL OR ${products.imageUrl} LIKE '%/catalog/%')` : undefined,
        ),
      )
      .orderBy(asc(products.name))
      .limit(Math.min(opts.limit ?? 50, 200))
      .offset(opts.offset ?? 0);
  }

  async get(tenantId: string, id: string) {
    const [product] = await this.db
      .select()
      .from(products)
      .where(and(eq(products.id, id), eq(products.tenantId, tenantId)));
    if (!product) throw new NotFoundException('Không tìm thấy sản phẩm');
    const barcodes = await this.db.select().from(productBarcodes).where(eq(productBarcodes.productId, id));
    return { ...product, barcodes };
  }

  /**
   * Tra mã khi quét ở POS. Thứ tự: mã vạch đã đăng ký → mã cân (PLU).
   * Giá: giá riêng của quy cách > factor × (giá cửa hàng ?? giá chung).
   */
  async scan(tenantId: string, storeId: string, code: string): Promise<ScanResult> {
    const [hit] = await this.db
      .select({ product: products, barcode: productBarcodes, storePrice: storeProductPrices.salePrice })
      .from(productBarcodes)
      .innerJoin(products, eq(products.id, productBarcodes.productId))
      .leftJoin(
        storeProductPrices,
        and(eq(storeProductPrices.productId, products.id), eq(storeProductPrices.storeId, storeId)),
      )
      .where(and(eq(productBarcodes.tenantId, tenantId), eq(productBarcodes.barcode, code), eq(products.isActive, true)));

    if (hit) {
      const base = hit.storePrice ?? hit.product.salePrice;
      return {
        productId: hit.product.id,
        sku: hit.product.sku,
        name: hit.product.name,
        barcodeId: hit.barcode.id,
        unitName: hit.barcode.unitName,
        unitFactor: hit.barcode.unitFactor,
        unitPrice: hit.barcode.salePrice ?? Math.round((toMilli(hit.barcode.unitFactor) * base) / 1000),
        vatRate: hit.product.vatRate,
        tracksExpiry: hit.product.tracksExpiry,
      };
    }

    const scale = parseScaleBarcode(code);
    if (scale) {
      const [row] = await this.db
        .select({ product: products, storePrice: storeProductPrices.salePrice })
        .from(products)
        .leftJoin(
          storeProductPrices,
          and(eq(storeProductPrices.productId, products.id), eq(storeProductPrices.storeId, storeId)),
        )
        .where(and(eq(products.tenantId, tenantId), eq(products.pluCode, scale.plu), eq(products.isActive, true)));
      if (row) {
        const pricePerKg = row.storePrice ?? row.product.salePrice;
        const result: ScanResult = {
          productId: row.product.id,
          sku: row.product.sku,
          name: row.product.name,
          barcodeId: null,
          unitName: row.product.baseUnit,
          unitFactor: '1.000',
          unitPrice: pricePerKg,
          vatRate: row.product.vatRate,
          tracksExpiry: row.product.tracksExpiry,
        };
        if (scale.mode === 'weight') {
          result.quantity = fromMilli(scale.value); // gram → kg (3 chữ số thập phân)
        } else {
          result.lineTotal = scale.value;
          result.quantity = fromMilli(Math.round((scale.value * 1000) / pricePerKg));
        }
        return result;
      }
    }
    throw new NotFoundException(`Không tìm thấy mã ${code}`);
  }

  /**
   * Toàn bộ danh mục đang bán của cửa hàng, giá đã áp dụng — POS lưu vào IndexedDB để quét mã khi mất mạng.
   * `version` = thời điểm sửa gần nhất → POS biết khi nào cần tải lại.
   */
  async posCatalog(tenantId: string, storeId: string) {
    const rows = await this.db
      .select({ product: products, storePrice: storeProductPrices.salePrice, category: categories.name })
      .from(products)
      .leftJoin(storeProductPrices, and(eq(storeProductPrices.productId, products.id), eq(storeProductPrices.storeId, storeId)))
      .leftJoin(categories, eq(categories.id, products.categoryId))
      .where(and(eq(products.tenantId, tenantId), eq(products.isActive, true)))
      .orderBy(asc(products.name));
    const codes = await this.db.select().from(productBarcodes).where(eq(productBarcodes.tenantId, tenantId));
    const byProduct = new Map<string, (typeof codes)[number][]>();
    for (const c of codes) byProduct.set(c.productId, [...(byProduct.get(c.productId) ?? []), c]);

    let version = 0;
    const items = rows.map(({ product: p, storePrice, category }) => {
      version = Math.max(version, p.updatedAt.getTime());
      const price = storePrice ?? p.salePrice;
      return {
        id: p.id, sku: p.sku, name: p.name, baseUnit: p.baseUnit, price, vatRate: p.vatRate, category: category ?? null,
        soldByWeight: p.soldByWeight, tracksExpiry: p.tracksExpiry, pluCode: p.pluCode,
        barcodes: (byProduct.get(p.id) ?? []).map((b) => ({
          id: b.id, barcode: b.barcode, unitName: b.unitName, unitFactor: b.unitFactor,
          price: b.salePrice ?? Math.round((toMilli(b.unitFactor) * price) / 1000),
        })),
      };
    });
    return { version: `${items.length}-${version}`, generatedAt: new Date().toISOString(), items };
  }

  private barcodeRow(tenantId: string, productId: string, b: BarcodeInput) {
    return {
      tenantId,
      productId,
      barcode: b.barcode,
      unitName: b.unitName,
      unitFactor: fromMilli(toMilli(b.unitFactor ?? 1)),
      salePrice: b.salePrice ?? null,
    };
  }

  private mapUnique(e: unknown) {
    if (isPgError(e, PG_UNIQUE_VIOLATION)) {
      return new ConflictException('Trùng mã SKU, mã vạch hoặc mã PLU đã có');
    }
    return e;
  }
}
