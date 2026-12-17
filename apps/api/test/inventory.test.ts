import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { eq } from 'drizzle-orm';
import { connect, daysFromNow, setup } from './helpers';
import { InsufficientStockException, UNKNOWN_LOT_CODE } from '../src/modules/inventory/inventory.service';
import { auditLogs, lots, stockMovements } from '../src/infra/database/schema';

const { pool, db } = connect();
after(() => pool.end());

describe('Xuất kho FEFO', () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  before(async () => (ctx = await setup(db)));

  it('lấy lô hết hạn sớm nhất trước, tách qua nhiều lô khi cần', async () => {
    const p = await ctx.product({ tracksExpiry: true });
    const late = await ctx.stockIn(p.id, 5, { expiryDate: daysFromNow(30), unitCost: 5000 });
    const early = await ctx.stockIn(p.id, 3, { expiryDate: daysFromNow(10), unitCost: 5200 }); // nhập sau, hết hạn trước

    const allocations = await db.transaction((tx) =>
      ctx.inventory.issue(tx, { tenantId: ctx.tenant.id, storeId: ctx.store.id, type: 'sale', items: [{ productId: p.id, quantity: 4 }] }),
    );

    assert.deepEqual(
      allocations.map((a) => [a.lotId, a.quantity, a.unitCost]),
      [[early, '3.000', 5200], [late, '1.000', 5000]],
    );
    assert.equal(await ctx.lotBalance(early), 0);
    assert.equal(await ctx.lotBalance(late), 4);
  });

  it('gộp nhiều dòng cùng sản phẩm, hỗ trợ số lượng lẻ (hàng cân)', async () => {
    const p = await ctx.product({ soldByWeight: true, baseUnit: 'kg' });
    await ctx.stockIn(p.id, 2.5);
    await db.transaction((tx) =>
      ctx.inventory.issue(tx, {
        tenantId: ctx.tenant.id, storeId: ctx.store.id, type: 'sale',
        items: [{ productId: p.id, quantity: 0.1 }, { productId: p.id, quantity: 0.2 }],
      }),
    );
    assert.equal(await ctx.balance(p.id), 2.2); // 0.1 + 0.2 không bị lỗi số thực
  });

  it('không đủ hàng → báo lỗi và KHÔNG ghi gì (rollback cả đơn)', async () => {
    const ok = await ctx.product();
    const short = await ctx.product();
    await ctx.stockIn(ok.id, 10);
    await ctx.stockIn(short.id, 2);

    await assert.rejects(
      db.transaction((tx) =>
        ctx.inventory.issue(tx, {
          tenantId: ctx.tenant.id, storeId: ctx.store.id, type: 'sale',
          items: [{ productId: ok.id, quantity: 1 }, { productId: short.id, quantity: 3 }],
        }),
      ),
      (e: unknown) => e instanceof InsufficientStockException && e.available === '2.000' && e.requested === '3.000',
    );
    assert.equal(await ctx.balance(ok.id), 10);
    assert.equal(await ctx.balance(short.id), 2);
  });

  it('đơn offline (allowNegative) ghi nhận phần thiếu thành tồn âm', async () => {
    const p = await ctx.product();
    await ctx.stockIn(p.id, 2);
    await db.transaction((tx) =>
      ctx.inventory.issue(tx, {
        tenantId: ctx.tenant.id, storeId: ctx.store.id, type: 'sale', allowNegative: true,
        items: [{ productId: p.id, quantity: 5 }],
      }),
    );
    assert.equal(await ctx.balance(p.id), -3);
  });

  it('bán âm sản phẩm chưa từng nhập → dùng lô "không rõ"', async () => {
    const p = await ctx.product();
    const [a] = await db.transaction((tx) =>
      ctx.inventory.issue(tx, {
        tenantId: ctx.tenant.id, storeId: ctx.store.id, type: 'sale', allowNegative: true,
        items: [{ productId: p.id, quantity: 1 }],
      }),
    );
    const [lot] = await db.select().from(lots).where(eq(lots.id, a.lotId));
    assert.equal(lot.lotCode, UNKNOWN_LOT_CODE);
    assert.equal(await ctx.balance(p.id), -1);
  });
});

describe('Đồng thời: nhiều quầy cùng bán', () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  before(async () => (ctx = await setup(db)));

  it('10 quầy cùng bán MÓN CUỐI → đúng 1 quầy bán được, tồn = 0', async () => {
    const p = await ctx.product();
    await ctx.stockIn(p.id, 1);

    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () =>
        db.transaction(async (tx) => {
          const r = await ctx.inventory.issue(tx, {
            tenantId: ctx.tenant.id, storeId: ctx.store.id, type: 'sale', items: [{ productId: p.id, quantity: 1 }],
          });
          await new Promise((res) => setTimeout(res, 20)); // giữ khóa một chút để các quầy khác phải chờ
          return r;
        }),
      ),
    );

    const ok = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    assert.equal(ok.length, 1);
    assert.ok(rejected.every((r) => r.reason instanceof InsufficientStockException));
    assert.equal(await ctx.balance(p.id), 0);
  });

  it('đơn [A,B] và [B,A] chạy song song không bị deadlock (khóa theo thứ tự product_id)', async () => {
    const a = await ctx.product();
    const b = await ctx.product();
    await ctx.stockIn(a.id, 1000);
    await ctx.stockIn(b.id, 1000);

    const sell = (first: string, second: string) =>
      db.transaction((tx) =>
        ctx.inventory.issue(tx, {
          tenantId: ctx.tenant.id, storeId: ctx.store.id, type: 'sale',
          items: [{ productId: first, quantity: 1 }, { productId: second, quantity: 1 }],
        }),
      );
    // Nếu khóa theo thứ tự trong giỏ hàng, PostgreSQL sẽ báo deadlock (40P01) ở đây
    await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? sell(a.id, b.id) : sell(b.id, a.id))));

    assert.equal(await ctx.balance(a.id), 980);
    assert.equal(await ctx.balance(b.id), 980);
  });
});

describe('Hủy hàng', () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  before(async () => (ctx = await setup(db)));

  it('hủy đúng lô chỉ định, ghi audit log; hủy quá tồn bị chặn', async () => {
    const p = await ctx.product({ tracksExpiry: true });
    const lot = await ctx.stockIn(p.id, 5, { expiryDate: daysFromNow(-1), unitCost: 7000 });

    const r = await ctx.inventory.writeOff(ctx.user, ctx.store.id, { lotId: lot, quantity: 2, reason: 'Hết hạn' });
    assert.equal(r.remaining, '3.000');

    const [log] = await db.select().from(auditLogs).where(eq(auditLogs.entityId, lot));
    assert.equal(log.action, 'stock.write_off');
    assert.deepEqual(log.data, { quantity: '2.000', reason: 'Hết hạn', valueAtCost: 14000 });

    await assert.rejects(
      ctx.inventory.writeOff(ctx.user, ctx.store.id, { lotId: lot, quantity: 4, reason: 'Hết hạn' }),
      InsufficientStockException,
    );
    const moves = await db.select().from(stockMovements).where(eq(stockMovements.lotId, lot));
    assert.equal(moves.length, 2); // nhập + 1 lần hủy thành công
  });

  it('danh sách cận date dùng ngưỡng riêng của từng sản phẩm', async () => {
    const strict = await ctx.product({ tracksExpiry: true, nearExpiryDays: 30, name: 'Ngưỡng 30 ngày' });
    const loose = await ctx.product({ tracksExpiry: true, nearExpiryDays: 3, name: 'Ngưỡng 3 ngày' });
    await ctx.stockIn(strict.id, 1, { expiryDate: daysFromNow(20) });
    await ctx.stockIn(loose.id, 1, { expiryDate: daysFromNow(20) });

    const names = (await ctx.inventory.nearExpiry(ctx.tenant.id, ctx.store.id)).map((r) => r.name);
    assert.ok(names.includes('Ngưỡng 30 ngày'));
    assert.ok(!names.includes('Ngưỡng 3 ngày'));
  });
});
