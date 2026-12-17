/**
 * Hợp đồng chung cho mọi nhà cung cấp HĐĐT. Module invoicing KHÔNG biết chi tiết từng nhà —
 * quy định đổi hay đổi nhà cung cấp chỉ cần viết adapter mới.
 */
export interface InvoiceLine {
  name: string;
  unit: string;
  quantity: string;
  unitPrice: number; // đã gồm thuế (giá bán lẻ)
  discount: number;
  amount: number; // thành tiền đã gồm thuế
  vatRate: number | null; // null = không chịu thuế / hộ kinh doanh
}

export interface VatGroup {
  rate: number | null;
  base: number; // tiền trước thuế
  vat: number;
  total: number;
}

export interface InvoiceRequest {
  /** Khóa chống trùng do ta sinh — gửi mọi lần gọi, dùng để tra lại khi không rõ kết quả. */
  referenceCode: string;
  seller: { name: string; taxCode: string | null; storeName: string; storeAddress: string | null; locationCode: string | null };
  /** null → "Người mua không lấy hóa đơn" (bán cho người tiêu dùng). */
  buyer: { name?: string; taxCode?: string; address?: string; email?: string; phone?: string } | null;
  lines: InvoiceLine[];
  vatBreakdown: VatGroup[];
  totalBeforeVat: number;
  vatAmount: number;
  totalAmount: number;
  paymentMethods: string[];
  soldAt: string;
}

export interface IssuedInvoice {
  providerTransactionId: string;
  templateCode?: string;
  series?: string;
  invoiceNo?: string;
  taxAuthorityCode?: string;
  lookupCode?: string;
  lookupUrl?: string;
  issuedAt: Date;
  raw?: unknown;
}

/** Nhà cung cấp trả lời rõ ràng là TỪ CHỐI (dữ liệu sai, hết hạn mức...). */
export class ProviderRejectedError extends Error {
  constructor(message: string, readonly retryable = false, readonly raw?: unknown) {
    super(message);
  }
}

/** Chắc chắn request CHƯA tới nhà cung cấp (vd. không kết nối được) → gửi lại an toàn. */
export class ProviderUnavailableError extends Error {}

/**
 * Mọi lỗi khác (timeout, đứt kết nối giữa chừng, 5xx không rõ) → KHÔNG BIẾT hóa đơn đã phát hành chưa.
 * Hệ thống chuyển sang 'unknown' và đối soát bằng findByReference trước khi gửi lại.
 */
export interface InvoiceProvider {
  readonly code: string;
  issue(req: InvoiceRequest): Promise<IssuedInvoice>;
  findByReference(referenceCode: string): Promise<IssuedInvoice | null>;
}

export const INVOICE_PROVIDER = Symbol('INVOICE_PROVIDER');
