import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { DB, type Database, type Tx } from '../../infra/database/database.module';
import { stores, tenants } from '../iam/iam.schema';
import { products } from '../catalog/catalog.schema';
import { orderLines, orders, payments } from '../sales/sales.schema';
import type { OrderCompletedPayload } from '../sales/sales.service';
import { invoiceEvents, invoiceOrders, invoices } from './invoicing.schema';
import {
  INVOICE_PROVIDER, ProviderRejectedError, ProviderUnavailableError,
  type InvoiceProvider, type InvoiceRequest, type VatGroup,
} from './providers/invoice-provider';

type Status = (typeof invoices.$inferSelect)['status'];
type Invoice = typeof invoices.$inferSelect;

const TIMEOUT_MS = Number(process.env.INVOICE_TIMEOUT_MS ?? 15_000);
/** Hóa đơn kẹt ở 'issuing' quá lâu (tiến trình chết giữa chừng) → coi như không rõ kết quả. */
const STALE_ISSUING_MS = 2 * 60_000;

/** Backoff: 30s, 1p, 2p, 4p... tối đa 1 giờ. */
export const backoffMs = (attempt: number) => Math.min(30_000 * 2 ** Math.max(0, attempt - 1), 3_600_000);

/** Tách tiền trước thuế từ giá đã gồm thuế, nhóm theo thuế suất. */
export function vatBreakdown(lines: { amount: number; vatRate: number | null }[]): VatGroup[] {
  const groups = new Map<string, VatGroup>();
  for (const l of lines) {
    const key = String(l.vatRate);
    const g = groups.get(key) ?? { rate: l.vatRate, base: 0, vat: 0, total: 0 };
    g.total += l.amount;
    groups.set(key, g);
  }
  for (const g of groups.values()) {
    g.base = g.rate ? Math.round((g.total * 100) / (100 + g.rate)) : g.total;
    g.vat = g.total - g.base;
  }
  return [...groups.values()];
}

@Injectable()
export class InvoicingService {
  private readonly logger = new Logger(InvoicingService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(INVOICE_PROVIDER) private readonly provider: InvoiceProvider,
  ) {}

  // ------------------------------------------------------------ Tạo hóa đơn từ sự kiện

  /** Handler OrderCompleted: chụp dữ liệu đơn thành yêu cầu phát hành, trạng thái 'pending'. */
  async createForOrder(tx: Tx, e: OrderCompletedPayload): Promise<string> {
    const [ctx] = await tx
      .select({ order: orders, tenant: tenants, store: stores })
      .from(orders)
      .innerJoin(tenants, eq(tenants.id, orders.tenantId))
      .innerJoin(stores, eq(stores.id, orders.storeId))
      .where(eq(orders.id, e.orderId));
    if (!ctx) throw new NotFoundException(`Không tìm thấy đơn ${e.orderId}`);

    const lines = await tx
      .select({ line: orderLines, name: products.name })
      .from(orderLines)
      .innerJoin(products, eq(products.id, orderLines.productId))
      .where(eq(orderLines.orderId, e.orderId))
      .orderBy(asc(orderLines.lineNo));
    const pays = await tx.select({ method: payments.method }).from(payments).where(eq(payments.orderId, e.orderId));

    // Giảm giá cấp đơn: phân bổ vào dòng cuối để tổng hóa đơn = tổng đơn
    const invLines = lines.map(({ line, name }) => ({
      name,
      unit: line.unitName,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      discount: line.discount,
      amount: line.lineTotal,
      vatRate: line.vatRate == null ? null : Number(line.vatRate),
    }));
    if (ctx.order.discountTotal > 0 && invLines.length) {
      const last = invLines[invLines.length - 1];
      last.discount += ctx.order.discountTotal;
      last.amount -= ctx.order.discountTotal;
    }
    const breakdown = vatBreakdown(invLines);
    const totalBeforeVat = breakdown.reduce((s, g) => s + g.base, 0);
    const vatAmount = breakdown.reduce((s, g) => s + g.vat, 0);

    const buyer = e.buyer && Object.values(e.buyer).some(Boolean) ? e.buyer : null;
    const request: InvoiceRequest = {
      referenceCode: `HD-${e.orderId}`,
      seller: {
        name: ctx.tenant.name, taxCode: ctx.tenant.taxCode, storeName: ctx.store.name,
        storeAddress: ctx.store.address, locationCode: ctx.store.taxLocationCode,
      },
      buyer,
      lines: invLines,
      vatBreakdown: breakdown,
      totalBeforeVat,
      vatAmount,
      totalAmount: ctx.order.total,
      paymentMethods: [...new Set(pays.map((p) => p.method))],
      soldAt: ctx.order.soldAt.toISOString(),
    };

    const [inv] = await tx
      .insert(invoices)
      .values({
        tenantId: e.tenantId,
        storeId: e.storeId,
        provider: this.provider.code,
        referenceCode: request.referenceCode,
        buyerName: buyer?.name, buyerTaxCode: buyer?.taxCode, buyerAddress: buyer?.address,
        buyerEmail: buyer?.email, buyerPhone: buyer?.phone,
        totalBeforeVat, vatAmount, totalAmount: ctx.order.total,
        vatBreakdown: breakdown,
        requestPayload: request,
      })
      .returning({ id: invoices.id });
    await tx.insert(invoiceOrders).values({ invoiceId: inv.id, orderId: e.orderId });
    await this.event(tx, inv.id, null, 'pending', 'Tạo từ đơn hàng');
    return inv.id;
  }

  /** Handler OrderVoided: HĐ chưa phát hành → hủy; đã phát hành → đánh dấu cần lập HĐ điều chỉnh/thay thế. */
  async onOrderVoided(tx: Tx, e: { orderId: string; reason: string }) {
    const rows = await tx
      .select({ inv: invoices })
      .from(invoiceOrders)
      .innerJoin(invoices, eq(invoices.id, invoiceOrders.invoiceId))
      .where(eq(invoiceOrders.orderId, e.orderId))
      .for('update', { of: invoices });
    for (const { inv } of rows) {
      if (inv.status === 'pending' || inv.status === 'failed') {
        await this.transition(tx, inv, 'cancelled', `Đơn bị hủy: ${e.reason}`);
      } else if (inv.status === 'issued' || inv.status === 'unknown' || inv.status === 'issuing') {
        await tx
          .update(invoices)
          .set({ lastError: 'Đơn đã hủy sau khi phát hành — cần lập hóa đơn điều chỉnh/thay thế', updatedAt: new Date() })
          .where(eq(invoices.id, inv.id));
        await this.event(tx, inv.id, inv.status, inv.status, 'Đơn bị hủy sau phát hành — cần xử lý điều chỉnh', { reason: e.reason });
      }
    }
  }

  // ------------------------------------------------------------ Phát hành (worker)

  /** Quét và xử lý các hóa đơn đến hạn. Nhiều worker chạy song song an toàn (SKIP LOCKED). */
  async processDue(limit = 20): Promise<number> {
    await this.db.execute(sql`
      UPDATE invoices SET status = 'unknown', next_retry_at = now(), updated_at = now(),
             last_error = 'Kẹt ở trạng thái issuing (tiến trình dừng giữa chừng)'
      WHERE status = 'issuing' AND updated_at < now() - ${`${STALE_ISSUING_MS} milliseconds`}::interval
    `);
    const due = await this.db
      .select({ id: invoices.id })
      .from(invoices)
      .where(
        sql`${invoices.status} = 'pending'
          OR (${invoices.status} IN ('failed', 'unknown') AND ${invoices.nextRetryAt} <= now())`,
      )
      .orderBy(asc(invoices.createdAt))
      .limit(limit);
    for (const { id } of due) {
      try {
        await this.processOne(id);
      } catch (err) {
        this.logger.error(`Xử lý hóa đơn ${id} lỗi: ${(err as Error).message}`);
      }
    }
    return due.length;
  }

  async processOne(invoiceId: string): Promise<Status | null> {
    // Bước 1: giữ hóa đơn (transaction ngắn) — KHÔNG gọi mạng khi đang giữ khóa DB
    const claimed = await this.db.transaction(async (tx) => {
      const [inv] = await tx.select().from(invoices).where(eq(invoices.id, invoiceId)).for('update', { skipLocked: true });
      if (!inv) return null;
      if (inv.status === 'unknown') return { inv, action: 'reconcile' as const };
      if (inv.status !== 'pending' && inv.status !== 'failed') return null;
      const [updated] = await tx
        .update(invoices)
        .set({ status: 'issuing', attempts: inv.attempts + 1, updatedAt: new Date() })
        .where(eq(invoices.id, invoiceId))
        .returning();
      await this.event(tx, invoiceId, inv.status, 'issuing', `Gửi lần ${updated.attempts}`);
      return { inv: updated, action: 'issue' as const };
    });
    if (!claimed) return null;
    return claimed.action === 'reconcile' ? this.reconcile(claimed.inv) : this.issue(claimed.inv);
  }

  private async issue(inv: Invoice): Promise<Status> {
    try {
      const result = await withTimeout(this.provider.issue(inv.requestPayload as InvoiceRequest), TIMEOUT_MS);
      return this.markIssued(inv, result, 'Phát hành thành công');
    } catch (err) {
      const message = (err as Error).message;
      return this.db.transaction(async (tx) => {
        if (err instanceof ProviderRejectedError) {
          const next = err.retryable ? new Date(Date.now() + backoffMs(inv.attempts)) : null;
          await this.transition(tx, inv, 'failed', `Bị từ chối: ${message}`, { nextRetryAt: next, lastError: message, responsePayload: err.raw ?? null });
          return 'failed' as const;
        }
        if (err instanceof ProviderUnavailableError) {
          await this.transition(tx, inv, 'failed', `Không gửi được: ${message}`, {
            nextRetryAt: new Date(Date.now() + backoffMs(inv.attempts)), lastError: message,
          });
          return 'failed' as const;
        }
        // Timeout / lỗi không rõ → có thể ĐÃ phát hành. Không gửi lại mù quáng.
        await this.transition(tx, inv, 'unknown', `Không rõ kết quả: ${message} — sẽ đối soát`, {
          nextRetryAt: new Date(Date.now() + 30_000), lastError: message,
        });
        return 'unknown' as const;
      });
    }
  }

  /** Đối soát hóa đơn 'unknown' bằng referenceCode: có rồi → issued; chắc chắn chưa có → gửi lại. */
  private async reconcile(inv: Invoice): Promise<Status> {
    try {
      const found = await withTimeout(this.provider.findByReference(inv.referenceCode), TIMEOUT_MS);
      if (found) return this.markIssued(inv, found, 'Đối soát: nhà cung cấp đã phát hành');
      return this.db.transaction(async (tx) => {
        await this.transition(tx, inv, 'pending', 'Đối soát: chưa phát hành → gửi lại', { nextRetryAt: null });
        return 'pending' as const;
      });
    } catch (err) {
      await this.db
        .update(invoices)
        .set({ nextRetryAt: new Date(Date.now() + backoffMs(inv.attempts)), lastError: `Đối soát lỗi: ${(err as Error).message}`, updatedAt: new Date() })
        .where(eq(invoices.id, inv.id));
      return 'unknown';
    }
  }

  private markIssued(inv: Invoice, r: Awaited<ReturnType<InvoiceProvider['issue']>>, message: string) {
    return this.db.transaction(async (tx) => {
      await this.transition(tx, inv, 'issued', message, {
        providerTransactionId: r.providerTransactionId, templateCode: r.templateCode, series: r.series,
        invoiceNo: r.invoiceNo, taxAuthorityCode: r.taxAuthorityCode, lookupCode: r.lookupCode,
        lookupUrl: r.lookupUrl, issuedAt: r.issuedAt, responsePayload: r.raw ?? null,
        lastError: null, nextRetryAt: null,
      });
      return 'issued' as const;
    });
  }

  // ------------------------------------------------------------ Thao tác tay (trang quản lý)

  async retry(tenantId: string, invoiceId: string) {
    return this.db.transaction(async (tx) => {
      const [inv] = await tx.select().from(invoices).where(and(eq(invoices.id, invoiceId), eq(invoices.tenantId, tenantId))).for('update');
      if (!inv) throw new NotFoundException('Không tìm thấy hóa đơn');
      if (inv.status !== 'failed' && inv.status !== 'unknown') throw new ConflictException(`Không thể gửi lại hóa đơn ở trạng thái ${inv.status}`);
      // unknown: vẫn đối soát trước (giữ trạng thái), chỉ đưa lịch về ngay bây giờ
      await tx.update(invoices).set({ nextRetryAt: new Date(), updatedAt: new Date() }).where(eq(invoices.id, invoiceId));
      await this.event(tx, invoiceId, inv.status, inv.status, 'Yêu cầu gửi lại thủ công');
      return { id: invoiceId, status: inv.status };
    });
  }

  /** Bổ sung thông tin người mua (khách xin hóa đơn công ty) khi HĐ chưa phát hành. */
  async updateBuyer(tenantId: string, invoiceId: string, buyer: NonNullable<InvoiceRequest['buyer']>) {
    return this.db.transaction(async (tx) => {
      const [inv] = await tx.select().from(invoices).where(and(eq(invoices.id, invoiceId), eq(invoices.tenantId, tenantId))).for('update');
      if (!inv) throw new NotFoundException('Không tìm thấy hóa đơn');
      if (inv.status !== 'pending' && inv.status !== 'failed') {
        throw new ConflictException('Hóa đơn đã gửi đi — muốn đổi người mua phải lập hóa đơn thay thế');
      }
      const request = { ...(inv.requestPayload as InvoiceRequest), buyer };
      const [row] = await tx
        .update(invoices)
        .set({
          buyerName: buyer.name, buyerTaxCode: buyer.taxCode, buyerAddress: buyer.address,
          buyerEmail: buyer.email, buyerPhone: buyer.phone, requestPayload: request, updatedAt: new Date(),
        })
        .where(eq(invoices.id, invoiceId))
        .returning();
      await this.event(tx, invoiceId, inv.status, inv.status, 'Cập nhật người mua', buyer);
      return row;
    });
  }

  async list(tenantId: string, storeId: string, opts: { status?: Status; limit?: number }) {
    return this.db
      .select({
        invoice: invoices,
        orderId: invoiceOrders.orderId,
        orderNo: orders.orderNo,
        orderStatus: orders.status,
      })
      .from(invoices)
      .leftJoin(invoiceOrders, eq(invoiceOrders.invoiceId, invoices.id))
      .leftJoin(orders, eq(orders.id, invoiceOrders.orderId))
      .where(and(eq(invoices.tenantId, tenantId), eq(invoices.storeId, storeId), opts.status ? eq(invoices.status, opts.status) : undefined))
      .orderBy(desc(invoices.createdAt))
      .limit(Math.min(opts.limit ?? 100, 500))
      .then((rows) => rows.map((r) => ({ ...r.invoice, requestPayload: undefined, orderId: r.orderId, orderNo: r.orderNo, orderStatus: r.orderStatus })));
  }

  async get(tenantId: string, invoiceId: string) {
    const [inv] = await this.db.select().from(invoices).where(and(eq(invoices.id, invoiceId), eq(invoices.tenantId, tenantId)));
    if (!inv) throw new NotFoundException('Không tìm thấy hóa đơn');
    const [events, links] = await Promise.all([
      this.db.select().from(invoiceEvents).where(eq(invoiceEvents.invoiceId, invoiceId)).orderBy(asc(invoiceEvents.id)),
      this.db.select({ orderId: invoiceOrders.orderId }).from(invoiceOrders).where(eq(invoiceOrders.invoiceId, invoiceId)),
    ]);
    return { ...inv, events, orderIds: links.map((l) => l.orderId) };
  }

  /** Hóa đơn của một đơn (POS dùng để in mã tra cứu). */
  async forOrder(tenantId: string, orderId: string) {
    const rows = await this.db
      .select({ invoice: invoices })
      .from(invoiceOrders)
      .innerJoin(invoices, eq(invoices.id, invoiceOrders.invoiceId))
      .where(and(eq(invoiceOrders.orderId, orderId), eq(invoices.tenantId, tenantId)))
      .orderBy(desc(invoices.createdAt));
    return rows.map((r) => ({ ...r.invoice, requestPayload: undefined }));
  }

  async counts(tenantId: string, storeId: string) {
    const rows = await this.db
      .select({ status: invoices.status, n: sql<number>`count(*)::int` })
      .from(invoices)
      .where(and(eq(invoices.tenantId, tenantId), eq(invoices.storeId, storeId), inArray(invoices.status, ['pending', 'issuing', 'unknown', 'failed'])))
      .groupBy(invoices.status);
    return Object.fromEntries(rows.map((r) => [r.status, r.n]));
  }

  // ------------------------------------------------------------ Nội bộ

  private async transition(tx: Tx, inv: Invoice, to: Status, message: string, extra: Partial<typeof invoices.$inferInsert> = {}) {
    await tx.update(invoices).set({ ...extra, status: to, updatedAt: new Date() }).where(eq(invoices.id, inv.id));
    await this.event(tx, inv.id, inv.status, to, message);
  }

  private async event(tx: Tx, invoiceId: string, from: Status | null, to: Status, message: string, data?: unknown) {
    await tx.insert(invoiceEvents).values({ invoiceId, fromStatus: from, toStatus: to, message, data: data ?? null });
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Hết thời gian chờ ${ms}ms`)), ms);
    p.then((v) => (clearTimeout(t), resolve(v)), (e) => (clearTimeout(t), reject(e)));
  });
}
