import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException, ConflictException, HttpException, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { connect, setup } from './helpers';
import { OnlineService } from '../src/modules/online/online.service';
import { InsufficientStockException } from '../src/modules/inventory/inventory.service';
import { orders, outboxEvents } from '../src/infra/database/schema';

const { pool, db } = connect();
after(() => pool.end());
const ok = async () => {};

describe('Bán hàng online', () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  let online: OnlineService;
  let phoneSeq = 0;
  const phone = () => `09${String(10_000_000 + ++phoneSeq).padStart(8, '0')}`;

  before(async () => {
    ctx = await setup(db);
    online = new OnlineService(db, ctx.sales);
  });

  const place = (items: { productId: string; barcodeId?: string; quantity: number }[], over: Record<string, unknown> = {}) =>
    online.placeOrder(ctx.tenant.code, ctx.store.id, {
      customer: { name: 'Nguyễn Văn A', phone: phone(), address: '1 Quang Trung' },
      fulfillment: 'delivery',
      paymentMethod: 'cod',
      items,
      ...over,
    });

  const idOf = async (code: string) => (await online.list(ctx.tenant.id, ctx.store.id, {})).find((o) => o.code === code)!.id;

  it('giá do server tính (kể cả quy cách thùng), client không gửi giá', async () => {
    const p = await ctx.product({ salePrice: 10000, barcodes: [{ barcode: `T${Date.now()}`, unitName: 'thùng 24', unitFactor: 24, salePrice: 220000 }] });
    await ctx.stockIn(p.id, 100);
    const r = await place([{ productId: p.id, quantity: 2 }, { productId: p.id, barcodeId: p.barcodes[0].id, quantity: 1 }]);
    assert.equal(r.total, 2 * 10000 + 220000);
    assert.match(r.code, /^OL[A-Z2-9]{6}$/);
  });

  it('không đủ hàng → 409 OUT_OF_STOCK, không tạo đơn', async () => {
    const p = await ctx.product({ salePrice: 60000 });
    await ctx.stockIn(p.id, 1);
    await assert.rejects(place([{ productId: p.id, quantity: 2 }]), (e: unknown) => e instanceof ConflictException);
  });

  it('giao hàng cần địa chỉ và đạt giá trị tối thiểu', async () => {
    const p = await ctx.product({ salePrice: 10000 });
    await ctx.stockIn(p.id, 10);
    await assert.rejects(place([{ productId: p.id, quantity: 1 }]), /tối thiểu/);
    await assert.rejects(
      place([{ productId: p.id, quantity: 9 }], { customer: { name: 'B', phone: phone() } }),
      BadRequestException,
    );
    const pickup = await place([{ productId: p.id, quantity: 1 }], { fulfillment: 'pickup', customer: { name: 'Bé', phone: phone() } });
    assert.equal(pickup.total, 10000); // đến lấy: không giới hạn tối thiểu
  });

  it('xác nhận → thành đơn bán thật: trừ kho, phát OrderCompleted (→ hóa đơn); bấm lại không trừ lần hai', async () => {
    const p = await ctx.product({ salePrice: 30000, vatRate: 8 });
    await ctx.stockIn(p.id, 10);
    const r = await place([{ productId: p.id, quantity: 3 }]);
    const id = await idOf(r.code);
    assert.equal(await ctx.balance(p.id), 10); // đặt hàng chưa trừ kho

    const confirmed = await online.confirm(ctx.user, id);
    assert.equal(confirmed.status, 'confirmed');
    assert.equal(await ctx.balance(p.id), 7);
    const [sale] = await db.select().from(orders).where(eq(orders.id, id));
    assert.equal(sale.orderNo, `WEB-${r.code}`);
    assert.equal(sale.deviceId, 'WEB');
    assert.equal((await db.select().from(outboxEvents).where(eq(outboxEvents.aggregateId, id))).length, 1);

    await assert.rejects(online.confirm(ctx.user, id), ConflictException);
    assert.equal(await ctx.balance(p.id), 7);
  });

  it('hai nhân viên cùng bấm xác nhận → chỉ trừ kho một lần', async () => {
    const p = await ctx.product({ salePrice: 30000 });
    await ctx.stockIn(p.id, 10);
    const id = await idOf((await place([{ productId: p.id, quantity: 2 }])).code);
    const results = await Promise.allSettled([online.confirm(ctx.user, id), online.confirm(ctx.user, id)]);
    assert.ok(results.some((r) => r.status === 'fulfilled'));
    assert.equal(await ctx.balance(p.id), 8);
  });

  it('hàng bị bán ở quầy trước khi xác nhận → 409, nhân viên có thể "vẫn bán"', async () => {
    const p = await ctx.product({ salePrice: 60000 });
    await ctx.stockIn(p.id, 1);
    const id = await idOf((await place([{ productId: p.id, quantity: 1 }])).code);
    const shift = await ctx.openShift();
    await ctx.sales.createOrder(ctx.user, ctx.store.id, ctx.orderInput(shift, [{ productId: p.id, quantity: 1, unitPrice: 60000 }]));
    await assert.rejects(online.confirm(ctx.user, id), InsufficientStockException);
    await online.confirm(ctx.user, id, { allowNegativeStock: true });
    assert.equal(await ctx.balance(p.id), -1);
  });

  it('giao → hoàn tất; hủy sau khi xác nhận → hoàn kho', async () => {
    const p = await ctx.product({ salePrice: 30000 });
    await ctx.stockIn(p.id, 10);
    const a = await idOf((await place([{ productId: p.id, quantity: 2 }])).code);
    await online.confirm(ctx.user, a);
    await online.startDelivery(ctx.user, a);
    assert.equal((await online.complete(ctx.user, a)).status, 'completed');
    await assert.rejects(online.cancel(ctx.user, a, 'Khách trả', ok), ConflictException);

    const b = await idOf((await place([{ productId: p.id, quantity: 3 }])).code);
    await online.confirm(ctx.user, b);
    assert.equal(await ctx.balance(p.id), 5);
    await online.cancel(ctx.user, b, 'Khách không nghe máy', ok);
    assert.equal(await ctx.balance(p.id), 8);
    const [sale] = await db.select().from(orders).where(eq(orders.id, b));
    assert.equal(sale.status, 'voided');
  });

  it('tra cứu cần đúng số điện thoại', async () => {
    const p = await ctx.product({ salePrice: 60000 });
    await ctx.stockIn(p.id, 5);
    const ph = phone();
    const r = await place([{ productId: p.id, quantity: 1 }], { customer: { name: 'C', phone: ph, address: 'x' } });
    const t = await online.track(ctx.tenant.code, r.code.toLowerCase(), `+84${ph.slice(1)}`);
    assert.equal(t.status, 'new');
    assert.equal(t.lines.length, 1);
    await assert.rejects(online.track(ctx.tenant.code, r.code, '0900000000'), NotFoundException);
  });

  it('chống spam: tối đa 5 đơn / số điện thoại / giờ', async () => {
    const p = await ctx.product({ salePrice: 60000 });
    await ctx.stockIn(p.id, 100);
    const ph = phone();
    for (let i = 0; i < 5; i++) await place([{ productId: p.id, quantity: 1 }], { customer: { name: 'D', phone: ph, address: 'x' } });
    await assert.rejects(
      place([{ productId: p.id, quantity: 1 }], { customer: { name: 'D', phone: ph, address: 'x' } }),
      (e: unknown) => e instanceof HttpException && e.getStatus() === 429,
    );
  });

  it('danh mục công khai: có còn hàng / bán chạy, không lộ giá vốn hay tồn chính xác', async () => {
    const p = await ctx.product({ salePrice: 15000, name: 'SP web' });
    await ctx.stockIn(p.id, 3);
    const c = await online.catalog(ctx.tenant.code, ctx.store.id);
    const item = c.items.find((i) => i.id === p.id)!;
    assert.equal(item.inStock, true);
    assert.equal(item.lowStock, true);
    assert.ok(!('stock' in item) && !('cost' in item) && !('unitCost' in item));
  });
});
