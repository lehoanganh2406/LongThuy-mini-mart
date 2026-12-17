import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { connect, setup } from './helpers';
import { InsufficientStockException } from '../src/modules/inventory/inventory.service';
import { orders, outboxEvents } from '../src/infra/database/schema';

const { pool, db } = connect();
after(() => pool.end());
const ok = async () => {};

describe('Đơn hàng', () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  before(async () => (ctx = await setup(db)));

  const events = (orderId: string) =>
    db.select().from(outboxEvents).where(eq(outboxEvents.aggregateId, orderId));

  it('ghi đơn: trừ kho, tính tổng phía server, phát OrderCompleted trong cùng transaction', async () => {
    const p = await ctx.product({ vatRate: 8 });
    await ctx.stockIn(p.id, 10);
    const shift = await ctx.openShift();
    const input = ctx.orderInput(shift, [{ productId: p.id, quantity: 3, unitPrice: 10000 }]);

    const r = await ctx.sales.createOrder(ctx.user, ctx.store.id, input);
    assert.equal(r.duplicate, false);
    assert.equal(r.order.total, 30000);
    assert.equal(await ctx.balance(p.id), 7);
    const ev = await events(input.id);
    assert.equal(ev.length, 1);
    assert.equal(ev[0].eventType, 'OrderCompleted');
  });

  it('POS gửi lại cùng đơn (mạng chập chờn) → không trừ kho lần hai', async () => {
    const p = await ctx.product();
    await ctx.stockIn(p.id, 10);
    const shift = await ctx.openShift();
    const input = ctx.orderInput(shift, [{ productId: p.id, quantity: 2, unitPrice: 5000 }]);

    await ctx.sales.createOrder(ctx.user, ctx.store.id, input);
    const again = await ctx.sales.createOrder(ctx.user, ctx.store.id, input);
    assert.equal(again.duplicate, true);
    assert.equal(await ctx.balance(p.id), 8);
    assert.equal((await events(input.id)).length, 1);
  });

  it('5 request cùng đơn đến CÙNG LÚC → 1 đơn, trừ kho 1 lần', async () => {
    const p = await ctx.product();
    await ctx.stockIn(p.id, 10);
    const shift = await ctx.openShift();
    const input = ctx.orderInput(shift, [{ productId: p.id, quantity: 1, unitPrice: 5000 }]);

    const results = await Promise.all(Array.from({ length: 5 }, () => ctx.sales.createOrder(ctx.user, ctx.store.id, input)));
    assert.equal(results.filter((r) => !r.duplicate).length, 1);
    assert.equal(await ctx.balance(p.id), 9);
    assert.equal((await events(input.id)).length, 1);
  });

  it('thanh toán không khớp tổng → từ chối, không ghi gì', async () => {
    const p = await ctx.product();
    await ctx.stockIn(p.id, 10);
    const shift = await ctx.openShift();
    const input = ctx.orderInput(shift, [{ productId: p.id, quantity: 1, unitPrice: 5000 }], {
      payments: [{ method: 'cash', amount: 4000 }],
    });
    await assert.rejects(ctx.sales.createOrder(ctx.user, ctx.store.id, input), BadRequestException);
    assert.equal(await ctx.balance(p.id), 10);
  });

  it('thiếu hàng khi online → 409, không có đơn; thu ngân xác nhận "vẫn bán" → ghi nhận + cảnh báo', async () => {
    const p = await ctx.product();
    await ctx.stockIn(p.id, 1);
    const shift = await ctx.openShift();
    const input = ctx.orderInput(shift, [{ productId: p.id, quantity: 2, unitPrice: 5000 }]);

    await assert.rejects(ctx.sales.createOrder(ctx.user, ctx.store.id, input), InsufficientStockException);
    assert.equal((await db.select().from(orders).where(eq(orders.id, input.id))).length, 0);

    const r = await ctx.sales.createOrder(ctx.user, ctx.store.id, { ...input, allowNegativeStock: true });
    assert.deepEqual(r.stockWarnings, [{ productId: p.id, quantity: '-1.000' }]);
  });

  it('đơn offline luôn được ghi nhận (kể cả tồn âm, kể cả ca đã chốt)', async () => {
    const p = await ctx.product();
    const shift = await ctx.openShift();
    const input = ctx.orderInput(shift, [{ productId: p.id, quantity: 1, unitPrice: 5000 }], { offline: true });
    await ctx.sales.closeShift(ctx.user, shift.id, { countedCash: 0 });
    const r = await ctx.sales.createOrder(ctx.user, ctx.store.id, input);
    assert.equal(r.duplicate, false);
    assert.equal(await ctx.balance(p.id), -1);
  });

  it('quy cách thùng: bán 2 thùng × 24 → trừ 48 lon', async () => {
    const p = await ctx.product();
    await ctx.stockIn(p.id, 100);
    const shift = await ctx.openShift();
    const input = ctx.orderInput(shift, [{ productId: p.id, quantity: 2, unitPrice: 300000 }]);
    input.lines[0].unitFactor = 24;
    input.lines[0].unitName = 'thùng';
    await ctx.sales.createOrder(ctx.user, ctx.store.id, input);
    assert.equal(await ctx.balance(p.id), 52);
  });

  it('hủy đơn → hoàn kho đúng lô, phát OrderVoided; hủy lần hai bị chặn', async () => {
    const p = await ctx.product();
    await ctx.stockIn(p.id, 5);
    const shift = await ctx.openShift();
    const input = ctx.orderInput(shift, [{ productId: p.id, quantity: 3, unitPrice: 5000 }]);
    await ctx.sales.createOrder(ctx.user, ctx.store.id, input);
    assert.equal(await ctx.balance(p.id), 2);

    await ctx.sales.voidOrder(ctx.user, input.id, 'Khách đổi ý', ok);
    assert.equal(await ctx.balance(p.id), 5);
    const types = (await events(input.id)).map((e) => e.eventType).sort();
    assert.deepEqual(types, ['OrderCompleted', 'OrderVoided']);
    await assert.rejects(ctx.sales.voidOrder(ctx.user, input.id, 'Lần hai', ok), ConflictException);
  });
});

describe('Ca bán', () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  before(async () => (ctx = await setup(db)));

  it('mở ca idempotent; quầy đang có ca thì không mở ca khác', async () => {
    const id = randomUUID();
    const a = await ctx.sales.openShift(ctx.user, ctx.store.id, { id, deviceId: 'Q1', openingCash: 500000 });
    const again = await ctx.sales.openShift(ctx.user, ctx.store.id, { id, deviceId: 'Q1', openingCash: 500000 });
    assert.equal(again.id, a.id);
    await assert.rejects(
      ctx.sales.openShift(ctx.user, ctx.store.id, { id: randomUUID(), deviceId: 'Q1', openingCash: 0 }),
      ConflictException,
    );
  });

  it('chốt ca: tiền dự kiến = đầu ca + tiền mặt thu; ghi nhận chênh lệch', async () => {
    const p = await ctx.product();
    await ctx.stockIn(p.id, 100);
    const shift = await ctx.openShift(200000);
    await ctx.sales.createOrder(ctx.user, ctx.store.id, ctx.orderInput(shift, [{ productId: p.id, quantity: 2, unitPrice: 15000 }]));
    const transfer = ctx.orderInput(shift, [{ productId: p.id, quantity: 1, unitPrice: 50000 }], {
      payments: [{ method: 'bank_transfer', amount: 50000, reference: 'FT123' }],
    });
    await ctx.sales.createOrder(ctx.user, ctx.store.id, transfer);
    const voided = ctx.orderInput(shift, [{ productId: p.id, quantity: 1, unitPrice: 99000 }]);
    await ctx.sales.createOrder(ctx.user, ctx.store.id, voided);
    await ctx.sales.voidOrder(ctx.user, voided.id, 'Nhầm', ok);

    const r = await ctx.sales.closeShift(ctx.user, shift.id, { countedCash: 225000 });
    assert.equal(r.expectedCash, 230000); // 200k + 30k (đơn hủy không tính)
    assert.equal(r.difference, -5000);
    assert.deepEqual(r.byMethod, { cash: 30000, bank_transfer: 50000 });
    await assert.rejects(ctx.sales.closeShift(ctx.user, shift.id, { countedCash: 0 }), ConflictException);
  });

  it('ca đã chốt không nhận đơn online', async () => {
    const p = await ctx.product();
    const shift = await ctx.openShift();
    await ctx.sales.closeShift(ctx.user, shift.id, { countedCash: 0 });
    await assert.rejects(
      ctx.sales.createOrder(ctx.user, ctx.store.id, ctx.orderInput(shift, [{ productId: p.id, quantity: 1, unitPrice: 1 }])),
      ConflictException,
    );
    assert.equal(
      (await db.select().from(orders).where(and(eq(orders.shiftId, shift.id)))).length,
      0,
    );
  });
});
