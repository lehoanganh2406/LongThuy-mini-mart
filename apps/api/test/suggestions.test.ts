import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { clearanceSuggestions, reorderSuggestion } from '../src/modules/reporting/suggestions';

describe('Gợi ý nhập hàng', () => {
  it('cần = bán TB × (chờ hàng + dự trữ) + tồn tối thiểu − tồn dùng được', () => {
    const r = reorderSuggestion({ avgDaily: 10, usableStock: 30, expiringBeforeArrival: 0, minStock: 20, leadTimeDays: 2, coverDays: 7 });
    assert.equal(r.suggestQty, 10 * 9 + 20 - 30);
  });
  it('hàng sắp hết hạn trước khi hàng mới về không được tính là tồn', () => {
    const r = reorderSuggestion({ avgDaily: 5, usableStock: 10, expiringBeforeArrival: 40, minStock: 0, leadTimeDays: 2, coverDays: 2 });
    assert.equal(r.suggestQty, 10);
    assert.ok(r.reasons.some((x) => x.includes('hết hạn')));
  });
  it('tồn trên điểm đặt hàng (dù chưa đầy kệ) → chưa gợi ý', () => {
    // điểm đặt hàng = 10×2 + 20 = 40; tồn 50 > 40 → chưa cần đặt, dù mức mục tiêu là 110
    assert.equal(reorderSuggestion({ avgDaily: 10, usableStock: 50, expiringBeforeArrival: 0, minStock: 20, leadTimeDays: 2, coverDays: 7 }).suggestQty, 0);
  });
  it('đủ hàng → không gợi ý', () => {
    assert.equal(reorderSuggestion({ avgDaily: 1, usableStock: 100, expiringBeforeArrival: 0, minStock: 5, leadTimeDays: 2, coverDays: 7 }).suggestQty, 0);
  });
});

describe('Gợi ý xả hàng', () => {
  it('lô bán kịp trước hạn → không xả', () => {
    assert.deepEqual(clearanceSuggestions([{ lotId: 'a', quantity: 10, daysLeft: 5 }], 5), []);
  });
  it('lô không kịp bán → xả phần dư, càng gần hạn giảm càng sâu', () => {
    const r = clearanceSuggestions([{ lotId: 'a', quantity: 30, daysLeft: 3 }], 5); // bán được 15, dư 15
    assert.deepEqual(r.map((x) => [x.lotId, x.atRiskQty, x.discountPercent]), [['a', 15, 30]]);
  });
  it('FEFO: lô hết hạn trước "ăn" phần bán được trước, lô sau mới bị dư', () => {
    const r = clearanceSuggestions(
      [
        { lotId: 'sau', quantity: 20, daysLeft: 6 },
        { lotId: 'truoc', quantity: 10, daysLeft: 2 },
      ],
      4,
    );
    // đến ngày 2 bán 8 → lô 'truoc' dư 2; đến ngày 6 bán 24 tổng, tồn cộng dồn 30 → dư 6, đã tính 2 → lô 'sau' dư 4
    assert.deepEqual(r.map((x) => [x.lotId, x.atRiskQty]), [['truoc', 2], ['sau', 4]]);
  });
  it('hết hạn hôm nay → giảm 50% bán nốt trong ngày', () => {
    const [r] = clearanceSuggestions([{ lotId: 'a', quantity: 3, daysLeft: 0 }], 1);
    assert.equal(r.discountPercent, 50);
  });
  it('đã hết hạn → đề xuất hủy, không giảm giá', () => {
    const [r] = clearanceSuggestions([{ lotId: 'a', quantity: 3, daysLeft: -1 }], 1);
    assert.equal(r.discountPercent, 0);
    assert.match(r.reason, /hủy/);
  });
  it('hàng cân giữ số lẻ, không làm tròn lên 1 kg', () => {
    const [r] = clearanceSuggestions([{ lotId: 'a', quantity: 0.225, daysLeft: 0 }], 0.1);
    assert.equal(r.atRiskQty, 0.225);
  });
});
