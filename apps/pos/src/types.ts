/** Kiểu dữ liệu theo hợp đồng API (docs/api.md). */

export type Role = 'owner' | 'manager' | 'cashier' | 'stock_keeper';

export interface StoreRef {
  id: string;
  name: string;
  role: Role;
}

export interface LoginResponse {
  accessToken: string;
  user: { id: string; fullName: string };
  stores: StoreRef[];
}

export interface CatalogBarcode {
  id: string;
  barcode: string;
  unitName: string;
  unitFactor: string; // "48.000"
  price: number;
}

export interface CatalogItem {
  id: string;
  sku: string;
  name: string;
  baseUnit: string;
  price: number;
  vatRate: string;
  soldByWeight: boolean;
  tracksExpiry: boolean;
  pluCode: string | null;
  /** Tên nhóm hàng (null nếu chưa phân nhóm; bản cache cũ có thể thiếu trường này) */
  category?: string | null;
  barcodes: CatalogBarcode[];
}

export interface CatalogResponse {
  version: string;
  generatedAt: string;
  items: CatalogItem[];
}

export interface ServerShift {
  id: string;
  storeId: string;
  deviceId: string;
  userId: string;
  status: 'open' | 'closed';
  openedAt: string;
  closedAt: string | null;
  openingCash: number;
  expectedCash: number | null;
  countedCash: number | null;
  note: string | null;
}

export interface ShiftSummary {
  shift: ServerShift;
  orders: { completed: number; voided: number };
  revenue: number;
  byMethod: Partial<Record<PaymentMethod, number>>;
  expectedCash: number;
  difference?: number;
}

export type PaymentMethod = 'cash' | 'bank_transfer' | 'card' | 'ewallet';

export interface OrderLinePayload {
  productId: string;
  barcodeId: string | null;
  unitName: string;
  unitFactor: number;
  quantity: number;
  unitPrice: number;
  discount: number;
}

export interface PaymentPayload {
  method: PaymentMethod;
  amount: number;
  tendered: number | null;
  reference: string | null;
}

/** Body của POST /stores/:storeId/orders — đúng như docs/api.md */
export interface OrderPayload {
  id: string;
  shiftId: string;
  deviceId: string;
  orderNo: string;
  soldAt: string;
  lines: OrderLinePayload[];
  discountTotal: number;
  payments: PaymentPayload[];
  buyer: null;
  offline: boolean;
  allowNegativeStock: boolean;
}

export interface StockWarning {
  productId: string;
  quantity: string;
}

export interface CreateOrderResponse {
  order: { id: string; orderNo: string; total: number };
  duplicate: boolean;
  stockWarnings: StockWarning[];
}

export interface Invoice {
  id: string;
  status: string;
  lookupCode: string | null;
  lookupUrl: string | null;
  invoiceNo: string | null;
  series: string | null;
}

/** Dữ liệu in hóa đơn bán lẻ (lưu kèm đơn trong outbox để in lại). */
export interface ReceiptData {
  orderId: string;
  storeName: string;
  orderNo: string;
  soldAt: string;
  cashierName: string;
  deviceId: string;
  lines: { name: string; unitName: string; qtyMilli: number; unitPrice: number; discount: number; total: number }[];
  subtotal: number;
  discountTotal: number;
  total: number;
  payments: PaymentPayload[];
  change: number;
}
