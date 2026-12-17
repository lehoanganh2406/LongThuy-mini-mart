/** Kiểu dữ liệu phản ánh response của API (apps/api). Số lượng là chuỗi "48.000", tiền là số nguyên VND. */

export type Role = 'owner' | 'manager' | 'cashier' | 'stock_keeper';

export interface StoreAccess {
  id: string;
  name: string;
  role: Role;
}

export interface LoginResponse {
  accessToken: string;
  user: { id: string; fullName: string };
  stores: StoreAccess[];
}

export interface Barcode {
  id: string;
  productId: string;
  barcode: string;
  unitName: string;
  unitFactor: string;
  salePrice: number | null;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  categoryId: string | null;
  imageUrl?: string | null;
  baseUnit: string;
  salePrice: number;
  vatRate: string | null;
  tracksExpiry: boolean;
  soldByWeight: boolean;
  pluCode: string | null;
  nearExpiryDays: number | null;
  leadTimeDays: number | null;
  minStock: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductDetail extends Product {
  barcodes: Barcode[];
}

export interface Category {
  id: string;
  name: string;
  productCount: number;
}

export interface PosCatalog {
  version: string;
  items: { id: string; price: number }[];
}

export interface Supplier {
  id: string;
  name: string;
  phone: string | null;
  taxCode: string | null;
  note: string | null;
  isActive: boolean;
}

export type ReceiptStatus = 'draft' | 'posted' | 'cancelled';

export interface PurchaseReceipt {
  id: string;
  storeId: string;
  supplierId: string | null;
  code: string;
  status: ReceiptStatus;
  receivedAt: string;
  totalAmount: number;
  paidAmount: number;
  note: string | null;
  createdBy: string | null;
  postedAt: string | null;
}

export interface PurchaseReceiptLine {
  id: string;
  lineNo: number;
  productId: string;
  lotCode: string | null;
  expiryDate: string | null;
  quantity: string;
  unitCost: number;
  lotId: string | null;
}

export interface PurchaseReceiptDetail extends PurchaseReceipt {
  lines: PurchaseReceiptLine[];
}

export interface StockRow {
  productId: string;
  sku: string;
  name: string;
  baseUnit: string;
  minStock: string;
  quantity: string;
  nearestExpiry: string | null;
}

export interface Lot {
  lotId: string;
  lotCode: string | null;
  expiryDate: string | null;
  receivedAt: string;
  unitCost: number;
  clearancePrice: number | null;
  quantity: string;
}

export interface NearExpiryLot {
  productId: string;
  sku: string;
  name: string;
  lotId: string;
  lotCode: string | null;
  expiryDate: string;
  daysLeft: number;
  quantity: string;
  unitCost: string | number;
  clearancePrice: number | null;
  valueAtCost: number;
}

export type MovementType =
  | 'purchase_receipt'
  | 'supplier_return'
  | 'sale'
  | 'sale_return'
  | 'adjustment'
  | 'stock_count'
  | 'write_off'
  | 'transfer_out'
  | 'transfer_in';

export interface StockMovement {
  id: number;
  productId: string;
  lotId: string;
  type: MovementType;
  quantity: string;
  unitCost: number | null;
  refType: string | null;
  refId: string | null;
  note: string | null;
  createdBy: string | null;
  occurredAt: string;
  recordedAt: string;
}

export type OrderStatus = 'completed' | 'voided';
export type PaymentMethod = 'cash' | 'bank_transfer' | 'card' | 'ewallet';

export interface Order {
  id: string;
  storeId: string;
  shiftId: string;
  deviceId: string;
  orderNo: string;
  status: OrderStatus;
  subtotal: number;
  discountTotal: number;
  total: number;
  soldAt: string;
  receivedAt: string;
  voidedAt: string | null;
  voidReason: string | null;
}

export interface OrderLine {
  id: string;
  lineNo: number;
  productId: string;
  productName: string;
  sku: string;
  unitName: string;
  unitFactor: string;
  quantity: string;
  baseQuantity: string;
  unitPrice: number;
  discount: number;
  vatRate: string | null;
  lineTotal: number;
}

export interface Payment {
  id: string;
  method: PaymentMethod;
  amount: number;
  tendered: number | null;
  reference: string | null;
}

export interface OrderDetail extends Order {
  lines: OrderLine[];
  payments: Payment[];
}

export type InvoiceStatus =
  | 'pending'
  | 'issuing'
  | 'unknown'
  | 'issued'
  | 'failed'
  | 'error_notified'
  | 'replaced'
  | 'adjusted'
  | 'cancelled';

export interface Invoice {
  id: string;
  storeId: string;
  kind: 'original' | 'replacement' | 'adjustment';
  originalInvoiceId: string | null;
  status: InvoiceStatus;
  taxStatus: 'not_required' | 'waiting' | 'sent' | 'accepted' | 'rejected';
  provider: string;
  referenceCode: string;
  templateCode: string | null;
  series: string | null;
  invoiceNo: string | null;
  lookupCode: string | null;
  lookupUrl: string | null;
  buyerName: string | null;
  buyerTaxCode: string | null;
  buyerAddress: string | null;
  buyerEmail: string | null;
  buyerPhone: string | null;
  totalBeforeVat: number;
  vatAmount: number;
  totalAmount: number;
  issuedAt: string | null;
  attempts: number;
  nextRetryAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceListItem extends Invoice {
  orderId: string | null;
  orderNo: string | null;
  orderStatus: OrderStatus | null;
}

export interface InvoiceEvent {
  id: number;
  fromStatus: InvoiceStatus | null;
  toStatus: InvoiceStatus;
  message: string | null;
  occurredAt: string;
}

export interface InvoiceDetail extends Invoice {
  events: InvoiceEvent[];
  orderIds: string[];
}

export type InvoiceCounts = Partial<Record<'pending' | 'issuing' | 'unknown' | 'failed', number>>;

export interface Dashboard {
  today: { revenue: number; orders: number; voided: number; avgBasket: number; cost: number; grossProfit: number };
  alerts: { lowStock: number; negativeStock: number; nearExpiry: number; invoicesPending: number; invoicesProblem: number };
}

export interface SalesDay {
  day: string;
  orders: number;
  revenue: number;
  discount: number;
  cost: number;
  grossProfit: number;
}

export interface SalesReport {
  from: string;
  to: string;
  days: SalesDay[];
  total: { orders: number; revenue: number; cost: number; grossProfit: number };
  byPaymentMethod: Partial<Record<PaymentMethod, number>>;
  note?: string;
}

export interface TopProduct {
  productId: string;
  name: string;
  sku: string;
  baseUnit: string;
  quantity: string;
  revenue: number;
  cost: number;
  grossProfit: number;
}

export interface ReorderItem {
  productId: string;
  name: string;
  sku: string;
  baseUnit: string;
  avgDaily: number;
  stock: number;
  expiringBeforeArrival: number;
  suggestQty: number;
  reasons: string[];
}

export interface ClearanceItem {
  productId: string;
  name: string;
  sku: string;
  baseUnit: string;
  lotId: string;
  lotCode: string | null;
  expiryDate: string;
  daysLeft: number;
  quantity: number;
  avgDaily: number;
  atRiskQty: number;
  discountPercent: number;
  suggestedPrice: number | null;
  unitCost: number;
  valueAtRisk: number;
  reason: string;
}

export type OnlineOrderStatus = 'new' | 'confirmed' | 'delivering' | 'completed' | 'cancelled';

export interface OnlineOrder {
  id: string;
  storeId: string;
  code: string;
  status: OnlineOrderStatus;
  fulfillment: 'delivery' | 'pickup';
  paymentMethod: 'cod' | 'bank_transfer';
  customerName: string;
  phone: string;
  address: string | null;
  note: string | null;
  total: number;
  salesOrderId: string | null;
  cancelReason: string | null;
  createdAt: string;
  confirmedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
}

export interface OnlineOrderDetail extends OnlineOrder {
  lines: { id: string; lineNo: number; name: string; unitName: string; quantity: string; unitPrice: number; lineTotal: number }[];
}

export type OnlineOrderCounts = Partial<Record<OnlineOrderStatus, number>>;
