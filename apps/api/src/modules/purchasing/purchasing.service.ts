import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { DB, type Database } from '../../infra/database/database.module';
import { isPgError, PG_UNIQUE_VIOLATION } from '../../common/pg-errors';
import { fromMilli, lineAmount, toMilli } from '../../common/quantity';
import type { AuthUser } from '../../common/auth';
import { products } from '../catalog/catalog.schema';
import { InventoryService } from '../inventory/inventory.service';
import { purchaseReceiptLines, purchaseReceipts, suppliers } from './purchasing.schema';

export interface ReceiptLineInput {
  productId: string;
  quantity: number; // đơn vị cơ sở
  unitCost: number; // đồng / đơn vị cơ sở
  lotCode?: string | null;
  expiryDate?: string | null; // YYYY-MM-DD
}

export interface ReceiptInput {
  supplierId?: string | null;
  code?: string;
  note?: string;
  receivedAt?: string;
  lines: ReceiptLineInput[];
}

@Injectable()
export class PurchasingService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(InventoryService) private readonly inventory: InventoryService,
  ) {}

  // ---------------- Nhà cung cấp ----------------

  async createSupplier(tenantId: string, input: { name: string; phone?: string; taxCode?: string; note?: string }) {
    const [row] = await this.db.insert(suppliers).values({ ...input, tenantId }).returning();
    return row;
  }

  listSuppliers(tenantId: string) {
    return this.db.select().from(suppliers).where(eq(suppliers.tenantId, tenantId)).orderBy(asc(suppliers.name));
  }

  // ---------------- Phiếu nhập ----------------

  /** Tạo phiếu nhập NHÁP. Chưa ảnh hưởng tồn kho cho tới khi post. */
  async createReceipt(user: AuthUser, storeId: string, input: ReceiptInput) {
    if (input.lines.length === 0) throw new BadRequestException('Phiếu nhập cần ít nhất 1 dòng');
    await this.assertProducts(user.tenantId, input.lines.map((l) => l.productId));
    if (input.supplierId) await this.assertSupplier(user.tenantId, input.supplierId);

    const total = input.lines.reduce((s, l) => s + lineAmount(l.quantity, l.unitCost), 0);
    try {
      return await this.db.transaction(async (tx) => {
        const [receipt] = await tx
          .insert(purchaseReceipts)
          .values({
            tenantId: user.tenantId,
            storeId,
            supplierId: input.supplierId ?? null,
            code: input.code ?? this.newCode(),
            note: input.note,
            receivedAt: input.receivedAt ? new Date(input.receivedAt) : new Date(),
            totalAmount: total,
            createdBy: user.userId,
          })
          .returning();
        const lines = await tx
          .insert(purchaseReceiptLines)
          .values(
            input.lines.map((l, i) => ({
              receiptId: receipt.id,
              lineNo: i + 1,
              productId: l.productId,
              quantity: fromMilli(toMilli(l.quantity)),
              unitCost: l.unitCost,
              lotCode: l.lotCode ?? null,
              expiryDate: l.expiryDate ?? null,
            })),
          )
          .returning();
        return { ...receipt, lines };
      });
    } catch (e) {
      if (isPgError(e, PG_UNIQUE_VIOLATION)) throw new ConflictException('Mã phiếu nhập đã tồn tại');
      throw e;
    }
  }

  /**
   * Ghi sổ phiếu nhập: mỗi dòng → 1 lô mới + 1 stock_movement (+), trong 1 transaction.
   * Khóa dòng phiếu (FOR UPDATE) để hai người bấm "Ghi sổ" cùng lúc không nhập kho hai lần.
   */
  async postReceipt(user: AuthUser, receiptId: string, assertAccess: (storeId: string) => Promise<unknown>) {
    return this.db.transaction(async (tx) => {
      const [receipt] = await tx
        .select()
        .from(purchaseReceipts)
        .where(and(eq(purchaseReceipts.id, receiptId), eq(purchaseReceipts.tenantId, user.tenantId)))
        .for('update');
      if (!receipt) throw new NotFoundException('Không tìm thấy phiếu nhập');
      await assertAccess(receipt.storeId);
      if (receipt.status !== 'draft') {
        throw new ConflictException(`Phiếu đang ở trạng thái "${receipt.status}", không ghi sổ được`);
      }

      const lines = await tx
        .select({ line: purchaseReceiptLines, tracksExpiry: products.tracksExpiry, productName: products.name })
        .from(purchaseReceiptLines)
        .innerJoin(products, eq(products.id, purchaseReceiptLines.productId))
        .where(eq(purchaseReceiptLines.receiptId, receiptId))
        .orderBy(asc(purchaseReceiptLines.lineNo));

      const missingExpiry = lines.filter((l) => l.tracksExpiry && !l.line.expiryDate);
      if (missingExpiry.length) {
        throw new BadRequestException({
          message: 'Thiếu hạn dùng cho sản phẩm theo dõi hạn dùng',
          products: missingExpiry.map((l) => ({ lineNo: l.line.lineNo, name: l.productName })),
        });
      }

      for (const { line } of lines) {
        const lotId = await this.inventory.receive(tx, {
          tenantId: user.tenantId,
          storeId: receipt.storeId,
          productId: line.productId,
          quantity: line.quantity,
          unitCost: line.unitCost,
          lotCode: line.lotCode,
          expiryDate: line.expiryDate,
          type: 'purchase_receipt',
          refType: 'purchase_receipt',
          refId: receipt.id,
          createdBy: user.userId,
          occurredAt: receipt.receivedAt,
        });
        await tx.update(purchaseReceiptLines).set({ lotId }).where(eq(purchaseReceiptLines.id, line.id));
      }

      const [posted] = await tx
        .update(purchaseReceipts)
        .set({ status: 'posted', postedAt: new Date() })
        .where(eq(purchaseReceipts.id, receiptId))
        .returning();
      return { ...posted, lineCount: lines.length };
    });
  }

  async cancelReceipt(user: AuthUser, receiptId: string, assertAccess: (storeId: string) => Promise<unknown>) {
    return this.db.transaction(async (tx) => {
      const [receipt] = await tx
        .select()
        .from(purchaseReceipts)
        .where(and(eq(purchaseReceipts.id, receiptId), eq(purchaseReceipts.tenantId, user.tenantId)))
        .for('update');
      if (!receipt) throw new NotFoundException('Không tìm thấy phiếu nhập');
      await assertAccess(receipt.storeId);
      if (receipt.status !== 'draft') {
        // Phiếu đã ghi sổ thì không hủy — sổ kho chỉ ghi thêm; sai thì làm phiếu trả hàng / điều chỉnh
        throw new ConflictException('Chỉ hủy được phiếu nháp. Phiếu đã ghi sổ: dùng trả hàng NCC hoặc điều chỉnh kho');
      }
      const [row] = await tx
        .update(purchaseReceipts)
        .set({ status: 'cancelled' })
        .where(eq(purchaseReceipts.id, receiptId))
        .returning();
      return row;
    });
  }

  async getReceipt(tenantId: string, receiptId: string) {
    const [receipt] = await this.db
      .select()
      .from(purchaseReceipts)
      .where(and(eq(purchaseReceipts.id, receiptId), eq(purchaseReceipts.tenantId, tenantId)));
    if (!receipt) throw new NotFoundException('Không tìm thấy phiếu nhập');
    const lines = await this.db
      .select()
      .from(purchaseReceiptLines)
      .where(eq(purchaseReceiptLines.receiptId, receiptId))
      .orderBy(asc(purchaseReceiptLines.lineNo));
    return { ...receipt, lines };
  }

  listReceipts(tenantId: string, storeId: string) {
    return this.db
      .select()
      .from(purchaseReceipts)
      .where(and(eq(purchaseReceipts.tenantId, tenantId), eq(purchaseReceipts.storeId, storeId)))
      .orderBy(desc(purchaseReceipts.receivedAt))
      .limit(100);
  }

  private async assertProducts(tenantId: string, ids: string[]) {
    const unique = [...new Set(ids)];
    const found = await this.db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.tenantId, tenantId), inArray(products.id, unique)));
    if (found.length !== unique.length) throw new BadRequestException('Có sản phẩm không tồn tại');
  }

  private async assertSupplier(tenantId: string, id: string) {
    const [row] = await this.db
      .select({ id: suppliers.id })
      .from(suppliers)
      .where(and(eq(suppliers.id, id), eq(suppliers.tenantId, tenantId)));
    if (!row) throw new BadRequestException('Nhà cung cấp không tồn tại');
  }

  private newCode() {
    const d = new Date();
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    return `PN-${ymd}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  }
}
