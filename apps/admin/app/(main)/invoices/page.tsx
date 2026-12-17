'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useSession } from '@/components/SessionContext';
import { INVOICE_STATUS, InvoiceStatusBadge, needsAdjustment } from '@/components/StatusBadges';
import { AsyncBlock, Badge, InfoBox, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';
import { useApi, useInitialQuery } from '@/lib/useApi';
import type { InvoiceCounts, InvoiceListItem, InvoiceStatus } from '@/lib/types';

type Filter = '' | InvoiceStatus | 'problem' | 'needs-adjustment';

const STATUS_ORDER: InvoiceStatus[] = ['pending', 'issuing', 'unknown', 'failed', 'issued', 'error_notified', 'replaced', 'adjusted', 'cancelled'];

export default function InvoicesPage() {
  const { storeId } = useSession();
  const router = useRouter();
  const initial = useInitialQuery();
  const [filter, setFilter] = useState<Filter>('');

  useEffect(() => {
    const s = initial.get('status');
    if (initial.get('problem')) setFilter('problem');
    else if (s && s in INVOICE_STATUS) setFilter(s as InvoiceStatus);
  }, [initial]);

  // Lọc trạng thái đơn lẻ thì gọi server; nhóm "problem"/"needs-adjustment" lọc phía client
  const serverStatus = filter && filter in INVOICE_STATUS ? filter : undefined;
  const list = useApi(() => api<InvoiceListItem[]>(`/stores/${storeId}/invoices`, { query: { status: serverStatus } }), [storeId, serverStatus]);
  const counts = useApi(() => api<InvoiceCounts>(`/stores/${storeId}/invoices/counts`), [storeId]);

  const c = counts.data ?? {};
  const chip = (f: Filter, label: string, n?: number, tone = '') => (
    <button className={`chip${filter === f ? ' active' : ''}${tone ? ` chip-${tone}` : ''}`} onClick={() => setFilter(f)}>
      {label}
      {n !== undefined && n > 0 && <span className="chip-count">{n}</span>}
    </button>
  );

  return (
    <>
      <PageHeader
        title="Hóa đơn điện tử"
        subtitle="Mỗi đơn bán sinh một hóa đơn, phát hành bất đồng bộ qua nhà cung cấp hóa đơn."
        actions={
          <button className="btn" onClick={() => (list.reload(), counts.reload())}>
            Làm mới
          </button>
        }
      />

      <div className="chips toolbar">
        {chip('', 'Tất cả')}
        {chip('pending', 'Chờ phát hành', c.pending, 'blue')}
        {chip('issuing', 'Đang phát hành', c.issuing, 'blue')}
        {chip('problem', 'Lỗi / không rõ', (c.failed ?? 0) + (c.unknown ?? 0), 'red')}
        {chip('issued', 'Đã phát hành')}
        {chip('needs-adjustment', 'Cần điều chỉnh (đơn đã hủy)', undefined, 'amber')}
        <select value={filter in INVOICE_STATUS ? filter : ''} onChange={(e) => setFilter(e.target.value as Filter)}>
          <option value="">Trạng thái khác…</option>
          {STATUS_ORDER.map((s) => (
            <option key={s} value={s}>
              {INVOICE_STATUS[s].label}
            </option>
          ))}
        </select>
      </div>

      {(filter === 'problem' || filter === 'unknown') && (
        <InfoBox tone="purple" title="Về trạng thái “Không rõ kết quả”:">
          {INVOICE_STATUS.unknown.desc}. Thường do gọi nhà cung cấp bị quá thời gian chờ. Hệ thống sẽ tra lại bằng mã tham chiếu; chỉ bấm “Gửi lại” khi cần đối soát ngay.
        </InfoBox>
      )}

      <div className="card no-pad">
        <AsyncBlock state={list}>
          {(rows) => {
            const shown = rows.filter((r) =>
              filter === 'problem' ? r.status === 'failed' || r.status === 'unknown' : filter === 'needs-adjustment' ? needsAdjustment(r) : true,
            );
            if (!shown.length) return <div className="state empty">Không có hóa đơn</div>;
            return (
              <div className="table-wrap">
                <table className="table hover">
                  <thead>
                    <tr>
                      <th>Tạo lúc</th>
                      <th>Đơn hàng</th>
                      <th>Ký hiệu / số HĐ</th>
                      <th>Người mua</th>
                      <th className="num">Tổng tiền</th>
                      <th>Trạng thái</th>
                      <th className="num">Lần gửi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((r) => (
                      <tr key={r.id} className="clickable" onClick={() => router.push(`/invoices/${r.id}`)}>
                        <td>{formatDateTime(r.createdAt)}</td>
                        <td className="mono">
                          {r.orderNo ?? '—'} {r.orderStatus === 'voided' && <Badge tone="red">đơn đã hủy</Badge>}
                        </td>
                        <td>{r.invoiceNo ? `${r.series ?? ''} ${r.invoiceNo}` : <span className="muted">—</span>}</td>
                        <td>{r.buyerName || r.buyerTaxCode || <span className="muted">Người tiêu dùng</span>}</td>
                        <td className="num">{formatMoney(r.totalAmount)}</td>
                        <td className="badges">
                          <InvoiceStatusBadge status={r.status} />
                          {needsAdjustment(r) && (
                            <Badge tone="amber" title="Hóa đơn đã phát hành nhưng đơn bị hủy sau đó: cần lập hóa đơn điều chỉnh/thay thế">
                              Cần điều chỉnh
                            </Badge>
                          )}
                          {r.kind !== 'original' && <Badge tone="gray">{r.kind === 'replacement' ? 'HĐ thay thế' : 'HĐ điều chỉnh'}</Badge>}
                        </td>
                        <td className="num">{r.attempts}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }}
        </AsyncBlock>
      </div>
      <p className="muted small">
        Hiển thị tối đa 100 hóa đơn gần nhất. <Link href="/orders">Xem đơn hàng ›</Link>
      </p>
    </>
  );
}
