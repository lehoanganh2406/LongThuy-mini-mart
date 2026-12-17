/**
 * Mã vạch cân điện tử EAN-13 in tại cửa hàng: 2F PPPPP VVVVV C
 *   2F    — tiền tố 20–29 (cân thường dùng 20–29; cấu hình theo cân của cửa hàng)
 *   PPPPP — mã PLU của sản phẩm (products.plu_code)
 *   VVVVV — trọng lượng gram (mode 'weight') hoặc thành tiền đồng (mode 'price')
 *   C     — số kiểm tra
 */
export type ScaleMode = 'weight' | 'price';

export interface ScaleBarcode {
  plu: string;
  mode: ScaleMode;
  /** gram (weight) hoặc đồng (price) */
  value: number;
}

export function isValidEan13(code: string): boolean {
  if (!/^\d{13}$/.test(code)) return false;
  const digits = [...code].map(Number);
  const sum = digits.slice(0, 12).reduce((s, d, i) => s + d * (i % 2 === 0 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === digits[12];
}

export function parseScaleBarcode(
  code: string,
  config: { prefixes: string[]; mode: ScaleMode } = { prefixes: ['20', '21', '22', '23', '24', '25', '26', '27', '28', '29'], mode: 'weight' },
): ScaleBarcode | null {
  if (!isValidEan13(code)) return null;
  if (!config.prefixes.includes(code.slice(0, 2))) return null;
  return { plu: code.slice(2, 7), mode: config.mode, value: Number(code.slice(7, 12)) };
}
