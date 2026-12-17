import { ProviderUnavailableError, type InvoiceProvider, type InvoiceRequest, type IssuedInvoice } from './invoice-provider';

/**
 * Adapter MISA meInvoice — CHƯA TRIỂN KHAI.
 *
 * Lý do: tài liệu API (doc.meinvoice.vn) chặn truy cập tự động khi nghiên cứu, và chưa có tài khoản sandbox.
 * Không viết theo phỏng đoán: sai định dạng hóa đơn là sai luật.
 *
 * Khi có sandbox, cần xác định:
 *  1. Xác thực (token/app id), endpoint phát hành HĐ khởi tạo từ máy tính tiền
 *  2. Trường chống trùng tương ứng referenceCode, API tra cứu theo mã đó (cho findByReference)
 *  3. Mapping thuế suất / "không chịu thuế", mã địa điểm kinh doanh, người mua không lấy hóa đơn
 *  4. Mã lỗi nào là từ chối (ProviderRejectedError) và lỗi nào là tạm thời
 * Xem docs/research/hoa-don-dien-tu.md.
 */
export class MisaInvoiceProvider implements InvoiceProvider {
  readonly code = 'misa';

  async issue(_req: InvoiceRequest): Promise<IssuedInvoice> {
    throw new ProviderUnavailableError('Adapter MISA chưa được cấu hình');
  }

  async findByReference(_referenceCode: string): Promise<IssuedInvoice | null> {
    throw new ProviderUnavailableError('Adapter MISA chưa được cấu hình');
  }
}
