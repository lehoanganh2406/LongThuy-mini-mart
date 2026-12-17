/**
 * Số lượng lưu numeric(14,3) → Drizzle trả về string. Tính toán bằng số nguyên
 * "phần nghìn" (milli) để tránh lỗi số thực: 0.1 + 0.2 !== 0.3.
 */
export function toMilli(q: string | number): number {
  const n = typeof q === 'number' ? q : Number(q);
  if (!Number.isFinite(n)) throw new Error(`Số lượng không hợp lệ: ${q}`);
  return Math.round(n * 1000);
}

export function fromMilli(m: number): string {
  return (m / 1000).toFixed(3);
}

/** Thành tiền = số lượng × đơn giá, làm tròn về đồng. */
export function lineAmount(quantity: string | number, unitPrice: number): number {
  return Math.round((toMilli(quantity) * unitPrice) / 1000);
}
