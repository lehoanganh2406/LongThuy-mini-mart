/**
 * Tiền: số nguyên VND. Số lượng: tính bằng số nguyên "phần nghìn" (milli) giống
 * backend (apps/api/src/common/quantity.ts) để tránh lỗi số thực 0.1 + 0.2.
 */

export function toMilli(q: string | number): number {
  const n = typeof q === 'number' ? q : Number(q);
  if (!Number.isFinite(n)) throw new Error(`Số lượng không hợp lệ: ${q}`);
  return Math.round(n * 1000);
}

export function fromMilli(m: number): string {
  return (m / 1000).toFixed(3);
}

/** Số lượng gửi API (number). m/1000 với m nguyên luôn biểu diễn chính xác tới 3 chữ số. */
export function milliToNumber(m: number): number {
  return Number(fromMilli(m));
}

/** Thành tiền = số lượng (milli) × đơn giá, làm tròn về đồng — cùng công thức với server. */
export function lineAmountMilli(qtyMilli: number, unitPrice: number): number {
  return Math.round((qtyMilli * unitPrice) / 1000);
}

const vndFmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });

/** 360000 → "360.000đ" */
export function formatVnd(n: number): string {
  return `${vndFmt.format(n)}đ`;
}

/** 360000 → "360.000" (không có đ, dùng trong ô nhập) */
export function formatNumber(n: number): string {
  return vndFmt.format(n);
}

/** Hiển thị số lượng: 1000 → "1", 1234 → "1,234" (kg) */
export function formatQty(m: number): string {
  if (m % 1000 === 0) return String(m / 1000);
  return (m / 1000).toFixed(3).replace(/0+$/, '').replace('.', ',');
}

/** Đọc số tiền người dùng gõ: "500.000" / "500000" → 500000 */
export function parseMoney(s: string): number {
  const digits = s.replace(/\D/g, '');
  return digits ? Math.min(Number(digits), 999_999_999_999) : 0;
}

/** Đọc số lượng người dùng gõ: "1,5" hoặc "1.5" → 1500 milli */
export function parseQtyMilli(s: string): number | null {
  const n = Number(s.trim().replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0) return null;
  const m = Math.round(n * 1000);
  return m > 0 ? m : null;
}
