/**
 * Giỏ hàng — hàm thuần (không side effect), tiền số nguyên, số lượng theo milli.
 * Công thức khớp server (sales.service.ts → compute):
 *   lineTotal = round(quantity × unitPrice) − discount;  total = Σ lineTotal − discountTotal
 */
import type { ScanHit } from './barcode';
import { lineAmountMilli } from './money';

export interface CartLine {
  key: string;
  productId: string;
  barcodeId: string | null;
  sku: string;
  name: string;
  unitName: string;
  unitFactor: string;
  qtyMilli: number;
  unitPrice: number;
  discount: number;
  /** Dòng từ tem cân: không gộp, sửa số lượng dạng kg */
  fromScale: boolean;
  soldByWeight: boolean;
}

export interface CartTotals {
  subtotal: number; // Σ lineTotal (đã trừ giảm giá dòng)
  lineDiscounts: number;
  orderDiscount: number;
  total: number;
  lineCount: number;
}

export function lineGross(l: CartLine): number {
  return lineAmountMilli(l.qtyMilli, l.unitPrice);
}

export function lineTotal(l: CartLine): number {
  return lineGross(l) - l.discount;
}

export function cartTotals(lines: CartLine[], orderDiscount: number): CartTotals {
  const subtotal = lines.reduce((s, l) => s + lineTotal(l), 0);
  const lineDiscounts = lines.reduce((s, l) => s + l.discount, 0);
  const od = Math.min(Math.max(0, orderDiscount), subtotal);
  return { subtotal, lineDiscounts, orderDiscount: od, total: subtotal - od, lineCount: lines.length };
}

let keySeq = 0;
const newKey = () => `l${Date.now().toString(36)}${(keySeq++).toString(36)}`;

/** Thêm hàng vừa quét. Cùng sản phẩm + cùng quy cách → cộng dồn; tem cân → luôn dòng mới. */
export function addHit(lines: CartLine[], hit: ScanHit, qtyMilli = 1000): { lines: CartLine[]; key: string } {
  const qty = hit.qtyMilli ?? qtyMilli;
  if (!hit.fromScale) {
    const idx = lines.findIndex(
      (l) => !l.fromScale && l.productId === hit.item.id && l.barcodeId === hit.barcodeId && l.unitName === hit.unitName,
    );
    if (idx >= 0) {
      const merged = { ...lines[idx], qtyMilli: lines[idx].qtyMilli + qty };
      // đưa dòng vừa quét lên cuối để thu ngân thấy ngay
      return { lines: [...lines.slice(0, idx), ...lines.slice(idx + 1), merged], key: merged.key };
    }
  }
  const line: CartLine = {
    key: newKey(),
    productId: hit.item.id,
    barcodeId: hit.barcodeId,
    sku: hit.item.sku,
    name: hit.item.name,
    unitName: hit.unitName,
    unitFactor: hit.unitFactor,
    qtyMilli: qty,
    unitPrice: hit.unitPrice,
    discount: 0,
    fromScale: !!hit.fromScale,
    soldByWeight: hit.item.soldByWeight,
  };
  return { lines: [...lines, line], key: line.key };
}

/** Giảm giá dòng không được vượt thành tiền (server trả 400 nếu vượt). */
function clampDiscount(l: CartLine): CartLine {
  const gross = lineGross(l);
  return l.discount > gross ? { ...l, discount: gross } : l;
}

export function setQty(lines: CartLine[], key: string, qtyMilli: number): CartLine[] {
  if (qtyMilli <= 0) return removeLine(lines, key);
  return lines.map((l) => (l.key === key ? clampDiscount({ ...l, qtyMilli }) : l));
}

export function changeQty(lines: CartLine[], key: string, deltaMilli: number): CartLine[] {
  const l = lines.find((x) => x.key === key);
  if (!l) return lines;
  return setQty(lines, key, l.qtyMilli + deltaMilli);
}

export function setLineDiscount(lines: CartLine[], key: string, discount: number): CartLine[] {
  return lines.map((l) => (l.key === key ? clampDiscount({ ...l, discount: Math.max(0, Math.round(discount)) }) : l));
}

export function removeLine(lines: CartLine[], key: string): CartLine[] {
  return lines.filter((l) => l.key !== key);
}
