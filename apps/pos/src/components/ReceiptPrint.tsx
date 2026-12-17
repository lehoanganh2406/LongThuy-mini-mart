/** Mẫu hóa đơn in nhiệt 80mm / 58mm. Ẩn trên màn hình, chỉ hiện trong @media print. */
import { formatNumber, formatQty, formatVnd } from '../money';
import { printStore } from '../print';
import { storage } from '../storage';
import { useStore } from '../store';
import type { PaymentMethod } from '../types';
import { formatDateTime } from './common';

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: 'Tiền mặt',
  bank_transfer: 'Chuyển khoản',
  card: 'Thẻ',
  ewallet: 'Ví điện tử',
};

export function ReceiptPrint() {
  const { receipt: r, invoiceLine, nonce } = useStore(printStore);
  if (!r) return null;
  const paper = storage.getPaper();
  return (
    <div className={`print-root paper-${paper}`} key={nonce}>
      {/* khổ giấy động theo cài đặt */}
      <style>{`@page { size: ${paper}mm auto; margin: 0; }`}</style>
      <div className="rc">
        <div className="rc-center rc-store">{r.storeName}</div>
        <div className="rc-center rc-title">HÓA ĐƠN BÁN LẺ</div>
        <div className="rc-row">
          <span>Số: {r.orderNo}</span>
        </div>
        <div className="rc-row">
          <span>{formatDateTime(r.soldAt)}</span>
        </div>
        <div className="rc-row">
          <span>
            Quầy {r.deviceId} · TN: {r.cashierName}
          </span>
        </div>
        <hr />
        {r.lines.map((l, i) => (
          <div key={i} className="rc-line">
            <div className="rc-name">{l.name}</div>
            <div className="rc-row">
              <span>
                {formatQty(l.qtyMilli)} {l.unitName} × {formatNumber(l.unitPrice)}
              </span>
              <span>{formatNumber(l.total + l.discount)}</span>
            </div>
            {l.discount > 0 && (
              <div className="rc-row">
                <span>&nbsp;&nbsp;Giảm giá</span>
                <span>-{formatNumber(l.discount)}</span>
              </div>
            )}
          </div>
        ))}
        <hr />
        <div className="rc-row">
          <span>Cộng tiền hàng</span>
          <span>{formatVnd(r.subtotal)}</span>
        </div>
        {r.discountTotal > 0 && (
          <div className="rc-row">
            <span>Giảm giá đơn</span>
            <span>-{formatVnd(r.discountTotal)}</span>
          </div>
        )}
        <div className="rc-row rc-total">
          <span>TỔNG CỘNG</span>
          <span>{formatVnd(r.total)}</span>
        </div>
        {r.payments.map((p, i) => (
          <div key={i}>
            <div className="rc-row">
              <span>{METHOD_LABEL[p.method]}</span>
              <span>{formatVnd(p.amount)}</span>
            </div>
            {p.method === 'cash' && p.tendered != null && p.tendered !== p.amount && (
              <div className="rc-row">
                <span>&nbsp;&nbsp;Khách đưa</span>
                <span>{formatVnd(p.tendered)}</span>
              </div>
            )}
            {p.reference && (
              <div className="rc-row">
                <span>&nbsp;&nbsp;Mã GD: {p.reference}</span>
              </div>
            )}
          </div>
        ))}
        {r.change > 0 && (
          <div className="rc-row">
            <span>Tiền thối</span>
            <span>{formatVnd(r.change)}</span>
          </div>
        )}
        <hr />
        <div className="rc-center rc-small">{invoiceLine}</div>
        <div className="rc-center rc-small">Cảm ơn quý khách!</div>
      </div>
    </div>
  );
}
