/**
 * Tra mã vạch HOÀN TOÀN OFFLINE từ danh mục đã cache.
 * Thứ tự giống server (catalog.service.ts → scan): mã đã đăng ký trước, rồi mới thử mã cân.
 *
 * Mã vạch cân EAN-13 in tại cửa hàng: 2F PPPPP VVVVV C (port từ apps/api/src/modules/catalog/scale-barcode.ts)
 *   2F    — tiền tố 20–29
 *   PPPPP — mã PLU của sản phẩm (pluCode)
 *   VVVVV — trọng lượng gram (mode 'weight') hoặc thành tiền đồng (mode 'price')
 *   C     — số kiểm tra
 */
import { toMilli } from './money';
import type { CatalogBarcode, CatalogItem } from './types';

export type ScaleMode = 'weight' | 'price';

export interface ScaleBarcode {
  plu: string;
  mode: ScaleMode;
  /** gram (weight) hoặc đồng (price) */
  value: number;
}

const SCALE_PREFIXES = ['20', '21', '22', '23', '24', '25', '26', '27', '28', '29'];

export function isValidEan13(code: string): boolean {
  if (!/^\d{13}$/.test(code)) return false;
  const digits = [...code].map(Number);
  const sum = digits.slice(0, 12).reduce((s, d, i) => s + d * (i % 2 === 0 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === digits[12];
}

export function parseScaleBarcode(
  code: string,
  config: { prefixes: string[]; mode: ScaleMode } = { prefixes: SCALE_PREFIXES, mode: 'weight' },
): ScaleBarcode | null {
  if (!isValidEan13(code)) return null;
  if (!config.prefixes.includes(code.slice(0, 2))) return null;
  return { plu: code.slice(2, 7), mode: config.mode, value: Number(code.slice(7, 12)) };
}

/** Kết quả quét — đủ để thêm một dòng vào giỏ. */
export interface ScanHit {
  item: CatalogItem;
  barcodeId: string | null;
  unitName: string;
  unitFactor: string;
  unitPrice: number;
  /** Có khi quét mã cân: số lượng (milli) đọc từ tem → luôn là dòng riêng */
  qtyMilli?: number;
  fromScale?: boolean;
}

export interface CatalogIndex {
  items: CatalogItem[];
  byBarcode: Map<string, { item: CatalogItem; barcode: CatalogBarcode }>;
  byPlu: Map<string, CatalogItem>;
}

export function buildIndex(items: CatalogItem[]): CatalogIndex {
  const byBarcode = new Map<string, { item: CatalogItem; barcode: CatalogBarcode }>();
  const byPlu = new Map<string, CatalogItem>();
  for (const item of items) {
    for (const b of item.barcodes) byBarcode.set(b.barcode, { item, barcode: b });
    if (item.pluCode) byPlu.set(item.pluCode, item);
  }
  return { items, byBarcode, byPlu };
}

export function lookupBarcode(index: CatalogIndex, rawCode: string): ScanHit | null {
  const code = rawCode.trim();
  const hit = index.byBarcode.get(code);
  if (hit) {
    return {
      item: hit.item,
      barcodeId: hit.barcode.id,
      unitName: hit.barcode.unitName,
      unitFactor: hit.barcode.unitFactor,
      unitPrice: hit.barcode.price,
    };
  }

  const scale = parseScaleBarcode(code);
  if (scale) {
    const item = index.byPlu.get(scale.plu);
    if (item) {
      const pricePerUnit = item.price;
      // weight: gram → milli kg là chính nó; price: suy ra số lượng từ thành tiền
      const qtyMilli = scale.mode === 'weight' ? scale.value : Math.round((scale.value * 1000) / pricePerUnit);
      if (qtyMilli <= 0) return null;
      return {
        item,
        barcodeId: null,
        unitName: item.baseUnit,
        unitFactor: '1.000',
        unitPrice: pricePerUnit,
        qtyMilli,
        fromScale: true,
      };
    }
  }
  return null;
}

/** Bỏ dấu tiếng Việt để tìm "sua hop" ra "Sữa hộp". */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

/** Tìm theo tên / SKU / mã vạch: mỗi quy cách (barcode) là một lựa chọn riêng. */
export function searchCatalog(index: CatalogIndex, query: string, limit = 50): ScanHit[] {
  const q = normalizeText(query);
  if (!q) return [];
  const words = q.split(/\s+/);
  const out: ScanHit[] = [];
  for (const item of index.items) {
    const hay = `${normalizeText(item.name)} ${item.sku.toLowerCase()} ${item.barcodes.map((b) => b.barcode).join(' ')}`;
    if (!words.every((w) => hay.includes(w))) continue;
    if (item.barcodes.length === 0) {
      out.push({ item, barcodeId: null, unitName: item.baseUnit, unitFactor: '1.000', unitPrice: item.price });
    } else {
      // quy cách nhỏ trước (lon trước thùng)
      const sorted = [...item.barcodes].sort((a, b) => toMilli(a.unitFactor) - toMilli(b.unitFactor));
      for (const b of sorted) {
        out.push({ item, barcodeId: b.id, unitName: b.unitName, unitFactor: b.unitFactor, unitPrice: b.price });
      }
    }
    if (out.length >= limit) break;
  }
  return out;
}
