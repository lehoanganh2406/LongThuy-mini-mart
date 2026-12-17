import {
  bigint, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid, type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { stores, tenants } from '../iam/iam.schema';
import { money } from '../catalog/catalog.schema';
import { orders } from '../sales/sales.schema';

/**
 * Vòng đời hóa đơn (theo NĐ 254/2026, TT 91/2026 — xem docs/research/hoa-don-dien-tu.md):
 * pending        — đã tạo, chờ gửi (vd. POS mất mạng: "chờ phát hành")
 * issuing        — worker đang gọi nhà cung cấp
 * unknown        — gọi xong nhưng KHÔNG biết kết quả (timeout, mất kết nối giữa chừng).
 *                  TUYỆT ĐỐI không tự gửi lại → đối soát bằng reference_code trước, tránh phát hành trùng.
 * issued         — có số hóa đơn / mã CQT
 * failed         — nhà cung cấp từ chối rõ ràng, sửa dữ liệu rồi thử lại (next_retry_at)
 * error_notified — đã gửi thông báo sai sót (Mẫu 04/SS-HĐĐT) cho lỗi nhỏ
 * replaced       — đã bị hóa đơn thay thế (sai nội dung quan trọng)
 * adjusted       — đã có hóa đơn điều chỉnh (vd. trả hàng)
 * cancelled      — hủy (giữ lại, chờ xác nhận nghiệp vụ còn hợp lệ theo TT 91)
 */
export const invoiceStatus = pgEnum('invoice_status', [
  'pending', 'issuing', 'unknown', 'issued', 'failed', 'error_notified', 'replaced', 'adjusted', 'cancelled',
]);

/** Trục riêng: trạng thái dữ liệu đã tới cơ quan thuế (HĐ máy tính tiền gửi cuối ngày). */
export const invoiceTaxStatus = pgEnum('invoice_tax_status', ['not_required', 'waiting', 'sent', 'accepted', 'rejected']);

export const invoiceKind = pgEnum('invoice_kind', ['original', 'replacement', 'adjustment']);

export const invoices = pgTable(
  'invoices',
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid().notNull().references(() => tenants.id),
    storeId: uuid().notNull().references(() => stores.id),
    kind: invoiceKind().notNull().default('original'),
    originalInvoiceId: uuid().references((): AnyPgColumn => invoices.id), // HĐ bị thay thế / điều chỉnh
    status: invoiceStatus().notNull().default('pending'),
    taxStatus: invoiceTaxStatus().notNull().default('waiting'),

    provider: text().notNull(), // mã adapter: 'misa' | 'viettel' | 'fake'...
    /** Khóa chống trùng DO TA SINH, gửi kèm mọi lần gọi nhà cung cấp; dùng để đối soát khi 'unknown'. */
    referenceCode: text().notNull(),
    providerTransactionId: text(),
    templateCode: text(), // mẫu số
    series: text(), // ký hiệu
    invoiceNo: text(), // số hóa đơn
    taxAuthorityCode: text(), // mã của cơ quan thuế
    lookupCode: text(), // mã tra cứu
    lookupUrl: text(),

    // Người mua — chỉ khi khách yêu cầu; trống = "Người mua không lấy hóa đơn / bán cho người tiêu dùng"
    buyerName: text(),
    buyerTaxCode: text(),
    buyerAddress: text(),
    buyerEmail: text(),
    buyerPhone: text(),

    totalBeforeVat: money().notNull(),
    vatAmount: money().notNull().default(0),
    totalAmount: money().notNull(),
    vatBreakdown: jsonb(), // [{ rate: 8, base: 100000, vat: 8000 }, ...]

    issuedAt: timestamp({ withTimezone: true }),
    taxSentAt: timestamp({ withTimezone: true }),
    attempts: integer().notNull().default(0),
    nextRetryAt: timestamp({ withTimezone: true }),
    lastError: text(),
    requestPayload: jsonb(), // ảnh chụp dữ liệu đã gửi (bất biến)
    responsePayload: jsonb(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.status, t.nextRetryAt), // worker quét HĐ cần gửi / retry / đối soát
    uniqueIndex().on(t.provider, t.referenceCode),
    index().on(t.originalInvoiceId),
  ],
);

/**
 * Nhiều-nhiều: hiện mỗi đơn 1 hóa đơn (quy định chưa cho gộp bán lẻ), nhưng HĐ thay thế/điều chỉnh
 * cũng gắn với đơn gốc, và sẵn sàng nếu sau này được xuất gộp cuối ngày.
 */
export const invoiceOrders = pgTable(
  'invoice_orders',
  {
    invoiceId: uuid().notNull().references(() => invoices.id),
    orderId: uuid().notNull().references(() => orders.id),
  },
  (t) => [primaryKey({ columns: [t.invoiceId, t.orderId] }), index().on(t.orderId)],
);

/** Lịch sử chuyển trạng thái — truy vết khi có tranh chấp / lỗi với nhà cung cấp. */
export const invoiceEvents = pgTable(
  'invoice_events',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    invoiceId: uuid().notNull().references(() => invoices.id),
    fromStatus: invoiceStatus(),
    toStatus: invoiceStatus().notNull(),
    message: text(),
    data: jsonb(),
    occurredAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.invoiceId, t.occurredAt)],
);
