import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { eq, inArray } from 'drizzle-orm';
import { connect, setup } from './helpers';
import { EventHandlerRegistry } from '../src/infra/outbox/event-handlers';
import { OutboxProcessor, type DispatchJob } from '../src/infra/outbox/outbox.processor';
import { InvoicingService, vatBreakdown } from '../src/modules/invoicing/invoicing.service';
import { FakeInvoiceProvider } from '../src/modules/invoicing/providers/fake.provider';
import { invoiceEvents, invoiceOrders, invoices } from '../src/infra/database/schema';
import type { OrderCompletedPayload } from '../src/modules/sales/sales.service';

const { pool, db } = connect();
after(() => pool.end());

describe('Tách thuế từ giá đã gồm thuế', () => {
  it('nhóm theo thuế suất, tổng khớp', () => {
    const g = vatBreakdown([
      { amount: 108000, vatRate: 8 },
      { amount: 54000, vatRate: 8 },
      { amount: 110000, vatRate: 10 },
      { amount: 20000, vatRate: null },
    ]);
    assert.deepEqual(g, [
      { rate: 8, base: 150000, vat: 12000, total: 162000 },
      { rate: 10, base: 100000, vat: 10000, total: 110000 },
      { rate: null, base: 20000, vat: 0, total: 20000 },
    ]);
  });
});

describe('Outbox → hóa đơn điện tử', () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  let provider: FakeInvoiceProvider;
  let invoicing: InvoicingService;
  let processor: OutboxProcessor;

  before(async () => {
    ctx = await setup(db);
    provider = new FakeInvoiceProvider('ok');
    invoicing = new InvoicingService(db, provider);
    const registry = new EventHandlerRegistry();
    registry.register({ consumer: 'invoicing', eventType: 'OrderCompleted', handle: async (tx, e) => void (await invoicing.createForOrder(tx, e.payload as OrderCompletedPayload)) });
    registry.register({ consumer: 'invoicing', eventType: 'OrderVoided', handle: (tx, e) => invoicing.onOrderVoided(tx, e.payload as { orderId: string; reason: string }) });
    processor = new OutboxProcessor(db, registry);
  });
  beforeEach(() => provider.setMode('ok'));

  /** Bán một đơn rồi chạy relay + consumer (thay cho BullMQ) → trả về hóa đơn. */
  async function sellAndDispatch(buyer: OrderCompletedPayload['buyer'] = null) {
    const p = await ctx.product({ vatRate: 8, name: 'Sữa' });
    await ctx.stockIn(p.id, 10);
    const shift = await ctx.openShift();
    const input = ctx.orderInput(shift, [{ productId: p.id, quantity: 2, unitPrice: 54000 }], { buyer });
    await ctx.sales.createOrder(ctx.user, ctx.store.id, input);
    const jobs = await relayAll();
    for (const j of jobs) await processor.handle(j);
    const [link] = await db.select().from(invoiceOrders).where(eq(invoiceOrders.orderId, input.id));
    return { orderId: input.id, invoiceId: link.invoiceId, jobs };
  }

  async function relayAll() {
    const jobs: DispatchJob[] = [];
    while (await processor.relayBatch(async (js) => void jobs.push(...js))) { /* lặp tới khi hết */ }
    return jobs;
  }

  const get = async (id: string) => (await db.select().from(invoices).where(eq(invoices.id, id)))[0];
  const forceDue = (id: string) => db.update(invoices).set({ nextRetryAt: new Date(Date.now() - 1000) }).where(eq(invoices.id, id));

  it('đơn → sự kiện → hóa đơn pending (chụp dữ liệu, tách thuế) → phát hành', async () => {
    const { invoiceId } = await sellAndDispatch();
    let inv = await get(invoiceId);
    assert.equal(inv.status, 'pending');
    assert.equal(inv.totalAmount, 108000);
    assert.equal(inv.vatAmount, 8000);
    assert.equal(inv.buyerName, null); // người tiêu dùng không lấy hóa đơn

    assert.equal(await invoicing.processOne(invoiceId), 'issued');
    inv = await get(invoiceId);
    assert.ok(inv.invoiceNo && inv.taxAuthorityCode && inv.lookupCode);
    const ev = await db.select().from(invoiceEvents).where(eq(invoiceEvents.invoiceId, invoiceId));
    assert.deepEqual(ev.map((e) => e.toStatus), ['pending', 'issuing', 'issued']);
  });

  it('BullMQ giao trùng job → consumer bỏ qua, chỉ 1 hóa đơn', async () => {
    const { orderId, jobs } = await sellAndDispatch();
    const again = await processor.handle(jobs.find((j) => j.event.aggregateId === orderId)!);
    assert.equal(again, false);
    assert.equal((await db.select().from(invoiceOrders).where(eq(invoiceOrders.orderId, orderId))).length, 1);
  });

  it('nhà cung cấp từ chối → failed, không tự gửi lại; gửi lại thủ công khi đã sửa', async () => {
    const { invoiceId } = await sellAndDispatch();
    provider.setMode('reject');
    assert.equal(await invoicing.processOne(invoiceId), 'failed');
    assert.equal((await get(invoiceId)).nextRetryAt, null);

    provider.setMode('ok');
    await invoicing.retry(ctx.tenant.id, invoiceId);
    assert.equal(await invoicing.processOne(invoiceId), 'issued');
  });

  it('ĐÃ phát hành nhưng mất phản hồi → unknown → đối soát thấy đã có → issued, KHÔNG phát hành trùng', async () => {
    const { invoiceId } = await sellAndDispatch();
    provider.setMode('timeout_after_issue');
    assert.equal(await invoicing.processOne(invoiceId), 'unknown');

    provider.setMode('ok');
    await forceDue(invoiceId);
    assert.equal(await invoicing.processOne(invoiceId), 'issued');
    const inv = await get(invoiceId);
    assert.equal(inv.attempts, 1); // chỉ gửi đúng 1 lần
    const ev = await db.select().from(invoiceEvents).where(eq(invoiceEvents.invoiceId, invoiceId));
    assert.ok(ev.some((e) => e.message?.startsWith('Đối soát: nhà cung cấp đã phát hành')));
  });

  it('timeout và nhà cung cấp CHƯA phát hành → unknown → đối soát → gửi lại → issued', async () => {
    const { invoiceId } = await sellAndDispatch();
    provider.setMode('timeout');
    assert.equal(await invoicing.processOne(invoiceId), 'unknown');
    provider.setMode('ok');
    await forceDue(invoiceId);
    assert.equal(await invoicing.processOne(invoiceId), 'pending');
    assert.equal(await invoicing.processOne(invoiceId), 'issued');
    assert.equal((await get(invoiceId)).attempts, 2);
  });

  it('không kết nối được → failed có lịch retry (backoff)', async () => {
    const { invoiceId } = await sellAndDispatch();
    provider.setMode('down');
    assert.equal(await invoicing.processOne(invoiceId), 'failed');
    assert.ok((await get(invoiceId)).nextRetryAt! > new Date());
  });

  it('hủy đơn trước khi phát hành → hóa đơn cancelled; sau phát hành → giữ issued + cảnh báo cần điều chỉnh', async () => {
    const before = await sellAndDispatch();
    await ctx.sales.voidOrder(ctx.user, before.orderId, 'Khách trả lại', async () => {});
    for (const j of await relayAll()) await processor.handle(j);
    assert.equal((await get(before.invoiceId)).status, 'cancelled');

    const afterIssue = await sellAndDispatch();
    await invoicing.processOne(afterIssue.invoiceId);
    await ctx.sales.voidOrder(ctx.user, afterIssue.orderId, 'Khách trả lại', async () => {});
    for (const j of await relayAll()) await processor.handle(j);
    const inv = await get(afterIssue.invoiceId);
    assert.equal(inv.status, 'issued');
    assert.match(inv.lastError ?? '', /điều chỉnh/);
  });

  it('khách xin hóa đơn công ty: lưu người mua; đổi người mua sau khi phát hành bị chặn', async () => {
    const { invoiceId } = await sellAndDispatch({ name: 'Công ty ABC', taxCode: '0312345678' });
    assert.equal((await get(invoiceId)).buyerTaxCode, '0312345678');
    await invoicing.processOne(invoiceId);
    await assert.rejects(invoicing.updateBuyer(ctx.tenant.id, invoiceId, { name: 'Khác' }), /thay thế/);
  });

  it('processDue: nhiều worker chạy song song không phát hành trùng', async () => {
    // tạo tuần tự (relay song song sẽ lấy sự kiện của nhau — đúng thiết kế SKIP LOCKED), phát hành song song
    const created = [await sellAndDispatch(), await sellAndDispatch(), await sellAndDispatch()];
    await Promise.all([invoicing.processDue(), invoicing.processDue(), invoicing.processDue()]);
    const rows = await db.select().from(invoices).where(inArray(invoices.id, created.map((c) => c.invoiceId)));
    assert.ok(rows.every((r) => r.status === 'issued' && r.attempts === 1));
  });
});
