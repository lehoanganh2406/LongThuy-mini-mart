import { API_URL, TENANT } from './config';
import type { Catalog, OrderInput, OutOfStockItem, PlacedOrder, ShopInfo, TrackedOrder } from './types';

/** Lỗi API đã được phân tích: status HTTP + thông điệp tiếng Việt + dữ liệu kèm theo. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public details: string[] = [],
    public outOfStock: OutOfStockItem[] = [],
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.');
  }
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) throw parseError(res.status, body);
  return body as T;
}

function parseError(status: number, body: unknown): ApiError {
  const b = (body ?? {}) as Record<string, unknown>;
  let message = typeof b.message === 'string' ? b.message : Array.isArray(b.message) ? b.message.join(', ') : '';
  const details = Array.isArray(b.errors)
    ? b.errors.map((e) => (typeof e === 'string' ? e : String((e as { message?: string })?.message ?? ''))).filter(Boolean)
    : [];
  const code = typeof b.code === 'string' ? b.code : undefined;
  const outOfStock = code === 'OUT_OF_STOCK' && Array.isArray(b.items) ? (b.items as OutOfStockItem[]) : [];
  if (!message) {
    message =
      status === 404 ? 'Không tìm thấy dữ liệu'
      : status === 429 ? 'Bạn thao tác quá nhanh, vui lòng thử lại sau'
      : status >= 500 ? 'Máy chủ đang bận, vui lòng thử lại sau'
      : 'Có lỗi xảy ra, vui lòng thử lại';
  }
  return new ApiError(status, message, code, details, outOfStock);
}

const base = `/shop/${encodeURIComponent(TENANT)}`;

export const api = {
  shopInfo: () => request<ShopInfo>(base),
  catalog: (storeId: string) => request<Catalog>(`${base}/stores/${storeId}/catalog`),
  placeOrder: (storeId: string, input: OrderInput) =>
    request<PlacedOrder>(`${base}/stores/${storeId}/orders`, { method: 'POST', body: JSON.stringify(input) }),
  track: (code: string, phone: string) =>
    request<TrackedOrder>(`${base}/orders/${encodeURIComponent(code.trim().toUpperCase())}?phone=${encodeURIComponent(phone)}`),
};
