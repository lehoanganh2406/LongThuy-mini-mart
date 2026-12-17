'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useConfirm } from '@/components/Confirm';
import { useSession } from '@/components/SessionContext';
import { INVOICE_STATUS, InvoiceStatusBadge, needsAdjustment } from '@/components/StatusBadges';
import { useToast } from '@/components/Toast';
import { AsyncBlock, InfoBox, PageHeader } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import type { InvoiceDetail, OrderDetail } from '@/lib/types';

const TAX_STATUS: Record<string, string> = {
  not_required: 'Không cần gửi',
  waiting: 'Chờ gửi cơ quan thuế (cuối ngày)',
  sent: 'Đã gửi cơ quan thuế',
  accepted: 'Cơ quan thuế đã tiếp nhận',
  rejected: 'Cơ quan thuế từ chối',
};

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { canManage } = useSession();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const inv = useApi(() => api<InvoiceDetail>(`/invoices/${id}`), [id]);
  const orderId = inv.data?.orderIds[0];
  const order = useApi(orderId ? () => api<OrderDetail>(`/orders/${orderId}`) : null, [orderId]);

  const retry = async (i: InvoiceDetail) => {
    const ok = await confirm({
      title: 'Gửi lại hóa đơn?',
      message:
        i.status === 'unknown' ? (
          <>
            <p>Hóa đơn đang ở trạng thái “Không rõ kết quả”. Hệ thống sẽ <b>đối soát trước</b> bằng mã tham chiếu {i.referenceCode} với nhà cung cấp:</p>
            <ul>
              <li>Nếu nhà cung cấp đã phát hành → cập nhật “Đã phát hành”, không phát hành lần hai.</li>
              <li>Nếu chưa → mới gửi phát hành lại.</li>
            </ul>
          </>
        ) : (
          <p>Hóa đơn sẽ được đưa vào hàng đợi gửi lại ngay. Hãy chắc chắn đã sửa nguyên nhân lỗi (vd. thông tin người mua).</p>
        ),
      confirmText: 'Gửi lại',
    });
    if (ok === null) return;
    setBusy(true);
    try {
      await api(`/invoices/${i.id}/retry`, { method: 'POST' });
      toast.success('Đã yêu cầu gửi lại — trạng thái sẽ cập nhật sau ít giây');
      inv.reload();
      setTimeout(inv.reload, 3000);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AsyncBlock state={inv}>
      {(i) => {
        const voided = order.data?.status === 'voided';
        const flag = needsAdjustment({ status: i.status, orderStatus: order.data?.status ?? null });
        return (
          <>
            <PageHeader
              title={i.invoiceNo ? `Hóa đơn ${i.series ?? ''} ${i.invoiceNo}` : 'Hóa đơn (chưa có số)'}
              subtitle={<Link href="/invoices">← Danh sách hóa đơn</Link>}
              actions={
                canManage &&
                (i.status === 'failed' || i.status === 'unknown') && (
                  <button className="btn btn-primary" disabled={busy} onClick={() => retry(i)}>
                    Gửi lại
                  </button>
                )
              }
            />

            {i.status === 'unknown' && (
              <InfoBox tone="purple" title="Không rõ kết quả">
                {INVOICE_STATUS.unknown.desc}. Lần gọi nhà cung cấp gần nhất không nhận được phản hồi rõ ràng (thường do quá thời gian chờ) nên chưa biết hóa đơn đã phát hành
                hay chưa.
              </InfoBox>
            )}
            {i.status === 'failed' && (
              <InfoBox tone="red" title="Phát hành lỗi">
                {i.lastError || 'Nhà cung cấp từ chối.'} {i.nextRetryAt && `Tự thử lại lúc ${formatDateTime(i.nextRetryAt)}.`}
              </InfoBox>
            )}
            {flag && (
              <InfoBox tone="amber" title="Cần điều chỉnh">
                Hóa đơn đã phát hành nhưng đơn hàng đã bị hủy {order.data?.voidedAt ? `lúc ${formatDateTime(order.data.voidedAt)}` : ''} (lý do: {order.data?.voidReason || '—'}).
                Cần lập hóa đơn điều chỉnh / thay thế với nhà cung cấp hóa đơn.
              </InfoBox>
            )}
            {voided && !flag && i.status !== 'cancelled' && <InfoBox tone="gray">Đơn hàng gốc đã bị hủy.</InfoBox>}

            <div className="two-col">
              <div className="card">
                <h2 className="card-title">Thông tin</h2>
                <dl className="meta-list">
                  <dt>Trạng thái</dt>
                  <dd>
                    <InvoiceStatusBadge status={i.status} />
                  </dd>
                  <dt>Loại</dt>
                  <dd>{i.kind === 'original' ? 'Hóa đơn gốc' : i.kind === 'replacement' ? 'Hóa đơn thay thế' : 'Hóa đơn điều chỉnh'}</dd>
                  <dt>Gửi cơ quan thuế</dt>
                  <dd>{TAX_STATUS[i.taxStatus] ?? i.taxStatus}</dd>
                  <dt>Mẫu số / ký hiệu / số</dt>
                  <dd>{[i.templateCode, i.series, i.invoiceNo].filter(Boolean).join(' · ') || '—'}</dd>
                  <dt>Mã tra cứu</dt>
                  <dd>
                    {i.lookupCode ?? '—'}{' '}
                    {i.lookupUrl && (
                      <a href={i.lookupUrl} target="_blank" rel="noreferrer">
                        mở trang tra cứu
                      </a>
                    )}
                  </dd>
                  <dt>Mã tham chiếu (chống trùng)</dt>
                  <dd className="mono small">{i.referenceCode}</dd>
                  <dt>Nhà cung cấp HĐ</dt>
                  <dd>{i.provider}</dd>
                  <dt>Phát hành lúc</dt>
                  <dd>{formatDateTime(i.issuedAt)}</dd>
                  <dt>Số lần gửi</dt>
                  <dd>{i.attempts}</dd>
                  <dt>Đơn hàng</dt>
                  <dd>
                    {order.data ? (
                      <Link href={`/orders?id=${order.data.id}`}>
                        {order.data.orderNo} {voided ? '(đã hủy)' : ''}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </dd>
                </dl>
              </div>
              <div className="card">
                <h2 className="card-title">Số tiền & người mua</h2>
                <dl className="meta-list">
                  <dt>Tiền trước thuế</dt>
                  <dd>{formatMoney(i.totalBeforeVat)}</dd>
                  <dt>Tiền thuế GTGT</dt>
                  <dd>{formatMoney(i.vatAmount)}</dd>
                  <dt>Tổng thanh toán</dt>
                  <dd>
                    <b>{formatMoney(i.totalAmount)}</b>
                  </dd>
                  <dt>Người mua</dt>
                  <dd>{i.buyerName || 'Người mua không lấy hóa đơn'}</dd>
                  {i.buyerTaxCode && (
                    <>
                      <dt>MST</dt>
                      <dd>{i.buyerTaxCode}</dd>
                    </>
                  )}
                  {i.buyerAddress && (
                    <>
                      <dt>Địa chỉ</dt>
                      <dd>{i.buyerAddress}</dd>
                    </>
                  )}
                  {(i.buyerEmail || i.buyerPhone) && (
                    <>
                      <dt>Liên hệ</dt>
                      <dd>{[i.buyerEmail, i.buyerPhone].filter(Boolean).join(' · ')}</dd>
                    </>
                  )}
                </dl>
              </div>
            </div>

            <div className="card">
              <h2 className="card-title">Lịch sử trạng thái</h2>
              {i.events.length === 0 ? (
                <p className="muted">Chưa có sự kiện</p>
              ) : (
                <ol className="timeline">
                  {i.events.map((e) => (
                    <li key={e.id} className={`tl-${INVOICE_STATUS[e.toStatus]?.tone ?? 'neutral'}`}>
                      <div className="tl-time">{formatDateTime(e.occurredAt)}</div>
                      <div className="tl-body">
                        {e.fromStatus && e.fromStatus !== e.toStatus && (
                          <>
                            <InvoiceStatusBadge status={e.fromStatus} /> →{' '}
                          </>
                        )}
                        <InvoiceStatusBadge status={e.toStatus} />
                        {e.message && <div className="tl-msg">{e.message}</div>}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </>
        );
      }}
    </AsyncBlock>
  );
}
