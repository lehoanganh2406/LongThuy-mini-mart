import { randomUUID } from 'node:crypto';
import { ProviderRejectedError, ProviderUnavailableError, type InvoiceProvider, type InvoiceRequest, type IssuedInvoice } from './invoice-provider';

/**
 * Nhà cung cấp GIẢ để phát triển & test, mô phỏng các tình huống thật:
 *  ok                  — phát hành thành công
 *  reject              — từ chối (dữ liệu sai)
 *  timeout             — treo, không phát hành
 *  timeout_after_issue — ĐÃ phát hành nhưng phản hồi bị mất (tình huống nguy hiểm nhất → 'unknown')
 *  down                — không kết nối được
 * Chọn bằng FAKE_INVOICE_MODE hoặc setMode() trong test.
 */
export type FakeMode = 'ok' | 'reject' | 'timeout' | 'timeout_after_issue' | 'down';

export class FakeInvoiceProvider implements InvoiceProvider {
  readonly code = 'fake';
  private readonly issued = new Map<string, IssuedInvoice>();
  private counter = 0;

  constructor(private mode: FakeMode = (process.env.FAKE_INVOICE_MODE as FakeMode) || 'ok') {}

  setMode(mode: FakeMode) {
    this.mode = mode;
  }

  async issue(req: InvoiceRequest): Promise<IssuedInvoice> {
    // Nhà cung cấp thật cũng chống trùng theo mã tham chiếu
    const already = this.issued.get(req.referenceCode);
    if (already) return already;

    switch (this.mode) {
      case 'reject':
        throw new ProviderRejectedError('Dữ liệu hóa đơn không hợp lệ (giả lập)');
      case 'down':
        throw new ProviderUnavailableError('Không kết nối được (giả lập)');
      case 'timeout':
        throw new Error('ETIMEDOUT (giả lập)');
    }

    this.counter += 1;
    const no = String(this.counter).padStart(8, '0');
    const result: IssuedInvoice = {
      providerTransactionId: randomUUID(),
      templateCode: '1',
      series: 'C26MTT',
      invoiceNo: no,
      taxAuthorityCode: `M1-26-FAKE-${no}`,
      lookupCode: req.referenceCode.slice(-10).toUpperCase(),
      lookupUrl: `https://example.invalid/tra-cuu/${req.referenceCode}`,
      issuedAt: new Date(),
    };
    this.issued.set(req.referenceCode, result);

    if (this.mode === 'timeout_after_issue') throw new Error('Socket hang up sau khi gửi (giả lập)');
    return result;
  }

  async findByReference(referenceCode: string) {
    return this.issued.get(referenceCode) ?? null;
  }
}
