// Kiểu dữ liệu trả về từ API công khai /shop/:tenant (xem apps/api/src/modules/online)

export interface StoreInfo {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
}

export interface ShopInfo {
  name: string;
  stores: StoreInfo[];
  minDeliveryTotal: number;
}

export interface Category {
  id: string;
  name: string;
}

export interface Pack {
  barcodeId: string;
  unitName: string;
  unitFactor: number;
  price: number;
  inStock: boolean;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  unit: string;
  price: number;
  soldByWeight: boolean;
  imageUrl: string | null;
  categoryId: string | null;
  category: string | null;
  inStock: boolean;
  lowStock: boolean;
  popularity: number;
  packs: Pack[];
}

export interface Catalog {
  store: { id: string; name: string };
  categories: Category[];
  items: Product[];
}

export type Fulfillment = 'delivery' | 'pickup';
export type PaymentMethod = 'cod' | 'bank_transfer';

export interface OrderInput {
  customer: { name: string; phone: string; address?: string };
  fulfillment: Fulfillment;
  paymentMethod: PaymentMethod;
  note?: string;
  items: { productId: string; barcodeId?: string; quantity: number }[];
}

export interface PlacedOrder {
  code: string;
  total: number;
  status: OrderStatus;
  createdAt: string;
}

export type OrderStatus = 'new' | 'confirmed' | 'delivering' | 'completed' | 'cancelled';

export interface TrackedOrder {
  code: string;
  status: OrderStatus;
  fulfillment: Fulfillment;
  paymentMethod: PaymentMethod;
  customerName: string;
  address: string | null;
  note?: string | null;
  total: number;
  cancelReason: string | null;
  createdAt: string;
  confirmedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  store: { name: string; phone: string | null };
  // quantity là chuỗi numeric từ Postgres (vd. "1.500") → luôn Number() trước khi dùng
  lines: { name: string; unitName: string; quantity: string | number; unitPrice: number; lineTotal: number }[];
}

export interface OutOfStockItem {
  productId: string;
  name: string;
  available: number;
}
