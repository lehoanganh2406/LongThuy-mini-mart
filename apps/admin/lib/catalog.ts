import { api } from './api';
import type { Lot, Product } from './types';

/** Lấy toàn bộ sản phẩm (phân trang 200/lần) — dùng để tra tên theo id */
export async function fetchAllProducts(): Promise<Product[]> {
  const out: Product[] = [];
  for (let offset = 0; offset < 5000; offset += 200) {
    const rows = await api<Product[]>('/products', { query: { limit: 200, offset } });
    out.push(...rows);
    if (rows.length < 200) break;
  }
  return out;
}

/** Giá vốn lần nhập gần nhất (theo lô còn trong kho) — gợi ý đơn giá nhập */
export async function lastUnitCost(storeId: string, productId: string): Promise<number | null> {
  try {
    const lots = await api<Lot[]>(`/stores/${storeId}/products/${productId}/lots`);
    if (!lots.length) return null;
    const latest = [...lots].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))[0];
    return latest.unitCost;
  } catch {
    return null;
  }
}

/** Khóa sessionStorage để chuyển gợi ý nhập hàng sang form phiếu nhập */
export const PURCHASE_PREFILL_KEY = 'admin.purchasePrefill';

export interface PurchasePrefillLine {
  productId: string;
  quantity: number;
}
