import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { connect, daysFromNow, setup } from './helpers';
import { purchaseReceiptLines, stockMovements } from '../src/infra/database/schema';

const { pool, db } = connect();
after(() => pool.end());
const noCheck = async () => {};

describe('Phiếu nhập hàng', () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  before(async () => (ctx = await setup(db)));

  it('nháp không ảnh hưởng kho; ghi sổ → sinh lô, nhập kho, tính tổng tiền', async () => {
    const p = await ctx.product({ tracksExpiry: true });
    const receipt = await ctx.purchasing.createReceipt(ctx.user, ctx.store.id, {
      lines: [
        { productId: p.id, quantity: 10, unitCost: 6000, expiryDate: daysFromNow(30) },
        { productId: p.id, quantity: 2.5, unitCost: 6100, expiryDate: daysFromNow(60) },
      ],
    });
    assert.equal(receipt.status, 'draft');
    assert.equal(receipt.totalAmount, 10 * 6000 + 15250);
    assert.equal(await ctx.balance(p.id), 0);

    const posted = await ctx.purchasing.postReceipt(ctx.user, receipt.id, noCheck);
    assert.equal(posted.status, 'posted');
    assert.equal(await ctx.balance(p.id), 12.5);

    const lines = await db.select().from(purchaseReceiptLines).where(eq(purchaseReceiptLines.receiptId, receipt.id));
    assert.ok(lines.every((l) => l.lotId));
    const moves = await db.select().from(stockMovements).where(eq(stockMovements.refId, receipt.id));
    assert.equal(moves.length, 2);
  });

  it('bấm "Ghi sổ" 5 lần cùng lúc → chỉ nhập kho 1 lần', async () => {
    const p = await ctx.product();
    const receipt = await ctx.purchasing.createReceipt(ctx.user, ctx.store.id, {
      lines: [{ productId: p.id, quantity: 7, unitCost: 1000 }],
    });
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => ctx.purchasing.postReceipt(ctx.user, receipt.id, noCheck)),
    );
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.ok(
      results.every((r) => r.status === 'fulfilled' || (r as PromiseRejectedResult).reason instanceof ConflictException),
    );
    assert.equal(await ctx.balance(p.id), 7);
  });

  it('thiếu hạn dùng cho sản phẩm theo dõi hạn → không ghi sổ, kho không đổi', async () => {
    const p = await ctx.product({ tracksExpiry: true });
    const receipt = await ctx.purchasing.createReceipt(ctx.user, ctx.store.id, {
      lines: [{ productId: p.id, quantity: 3, unitCost: 1000 }],
    });
    await assert.rejects(ctx.purchasing.postReceipt(ctx.user, receipt.id, noCheck), BadRequestException);
    assert.equal(await ctx.balance(p.id), 0);
    assert.equal((await ctx.purchasing.getReceipt(ctx.tenant.id, receipt.id)).status, 'draft');
  });

  it('phiếu đã ghi sổ không hủy được (sổ kho chỉ ghi thêm)', async () => {
    const p = await ctx.product();
    const receipt = await ctx.purchasing.createReceipt(ctx.user, ctx.store.id, {
      lines: [{ productId: p.id, quantity: 1, unitCost: 1000 }],
    });
    await ctx.purchasing.postReceipt(ctx.user, receipt.id, noCheck);
    await assert.rejects(ctx.purchasing.cancelReceipt(ctx.user, receipt.id, noCheck), ConflictException);
  });

  it('không xem/ghi sổ được phiếu của tenant khác', async () => {
    const other = await setup(db);
    const p = await ctx.product();
    const receipt = await ctx.purchasing.createReceipt(ctx.user, ctx.store.id, {
      lines: [{ productId: p.id, quantity: 1, unitCost: 1000 }],
    });
    await assert.rejects(other.purchasing.postReceipt(other.user, receipt.id, noCheck), /Không tìm thấy/);
  });
});
