import type { InvoiceStatus, OrderStatus, ReceiptStatus } from '@/lib/types';
import { Badge, type Tone } from './ui';

export const INVOICE_STATUS: Record<InvoiceStatus, { label: string; tone: Tone; desc: string }> = {
  pending: { label: 'Chờ phát hành', tone: 'blue', desc: 'Đang xếp hàng chờ gửi sang nhà cung cấp hóa đơn' },
  issuing: { label: 'Đang phát hành', tone: 'blue', desc: 'Đã gửi, đang chờ kết quả' },
  unknown: {
    label: 'Không rõ kết quả',
    tone: 'purple',
    desc: 'Không rõ kết quả — hệ thống đang đối soát, không gửi lại tự động để tránh phát hành trùng',
  },
  issued: { label: 'Đã phát hành', tone: 'green', desc: 'Hóa đơn đã phát hành thành công' },
  failed: { label: 'Lỗi', tone: 'red', desc: 'Nhà cung cấp từ chối — kiểm tra lỗi rồi gửi lại' },
  error_notified: { label: 'Đã thông báo sai sót', tone: 'amber', desc: 'Đã gửi Mẫu 04/SS-HĐĐT' },
  replaced: { label: 'Đã bị thay thế', tone: 'gray', desc: 'Đã có hóa đơn thay thế' },
  adjusted: { label: 'Đã điều chỉnh', tone: 'gray', desc: 'Đã có hóa đơn điều chỉnh' },
  cancelled: { label: 'Đã hủy', tone: 'gray', desc: 'Hóa đơn đã hủy' },
};

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  const s = INVOICE_STATUS[status] ?? { label: status, tone: 'neutral' as Tone, desc: '' };
  return (
    <Badge tone={s.tone} title={s.desc}>
      {s.label}
    </Badge>
  );
}

const RECEIPT: Record<ReceiptStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Nháp', tone: 'amber' },
  posted: { label: 'Đã ghi sổ', tone: 'green' },
  cancelled: { label: 'Đã hủy', tone: 'gray' },
};

export function ReceiptStatusBadge({ status }: { status: ReceiptStatus }) {
  const s = RECEIPT[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return status === 'completed' ? <Badge tone="green">Hoàn tất</Badge> : <Badge tone="red">Đã hủy</Badge>;
}

/** Hóa đơn đã phát hành nhưng đơn bị hủy sau đó → cần lập HĐ điều chỉnh/thay thế */
export function needsAdjustment(inv: { status: InvoiceStatus; orderStatus: OrderStatus | null }) {
  return inv.orderStatus === 'voided' && (inv.status === 'issued' || inv.status === 'error_notified');
}
