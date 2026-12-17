'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useConfirm } from '@/components/Confirm';
import { Modal } from '@/components/Modal';
import { useSession } from '@/components/SessionContext';
import { InvoiceStatusBadge, OrderStatusBadge } from '@/components/StatusBadges';
import { useToast } from '@/components/Toast';
import { AsyncBlock, Badge, InfoBox, PageHeader, StatCard } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { addDays, formatDateTime, formatMoney, formatQty, PAYMENT_LABELS, startOfDayVN, todayVN } from '@/lib/format';
import { useApi, useInitialQuery } from '@/lib/useApi';
import type { Invoice, Order, OrderDetail } from '@/lib/types';

export default function OrdersPage() {
  const { storeId } = useSession();
  const initial = useInitialQuery();
  const today = todayVN();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [status, setStatus] = useState<'' | 'completed' | 'voided'>('');
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    const id = initial.get('id');
    if (id) setOpenId(id);
  }, [initial]);

  const orders = useApi(
    () => api<Order[]>(`/stores/${storeId}/orders`, { query: { from: startOfDayVN(from), to: startOfDayVN(addDays(to, 1)) } }),
    [storeId, from, to],
  );

  const preset = (days: number) => {
    setFrom(addDays(today, -(days - 1)));
    setTo(today);
  };

  return (
    <>
      <PageHeader title="Đơn hàng" subtitle="Đơn bán từ các quầy POS (kể cả đơn tạo lúc mất mạng rồi đồng bộ sau)." />
      <div className="toolbar">
        <label className="inline-label">
          Từ <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="inline-label">
          đến <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </label>
        <div className="btn-group">
          <button className="btn btn-sm" onClick={() => preset(1)}>
            Hôm nay
          </button>
          <button className="btn btn-sm" onClick={() => preset(7)}>
            7 ngày
          </button>
          <button className="btn btn-sm" onClick={() => preset(30)}>
            30 ngày
          </button>
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="">Tất cả trạng thái</option>
          <option value="completed">Hoàn tất</option>
          <option value="voided">Đã hủy</option>
        </select>
      </div>

      <AsyncBlock state={orders}>
        {(rows) => {
          const done = rows.filter((o) => o.status === 'completed');
          const shown = rows.filter((o) => !status || o.status === status);
          return (
            <>
              <div className="grid-3">
                <StatCard label="Số đơn hoàn tất" value={done.length} hint={rows.length - done.length ? `${rows.length - done.length} đơn đã hủy` : undefined} />
                <StatCard label="Doanh thu" value={formatMoney(done.reduce((s, o) => s + o.total, 0))} />
                <StatCard label="Giảm giá" value={formatMoney(done.reduce((s, o) => s + o.discountTotal, 0))} />
              </div>
              {rows.length >= 100 && <InfoBox tone="amber">Chỉ hiển thị 100 đơn gần nhất trong khoảng — thu hẹp khoảng ngày để xem đủ.</InfoBox>}
              <div className="card no-pad">
                {shown.length === 0 ? (
                  <div className="state empty">Không có đơn trong khoảng thời gian này</div>
                ) : (
                  <div className="table-wrap">
                    <table className="table hover">
                      <thead>
                        <tr>
                          <th>Số đơn</th>
                          <th>Giờ bán</th>
                          <th>Quầy</th>
                          <th className="num">Giảm giá</th>
                          <th className="num">Tổng tiền</th>
                          <th>Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody>
                        {shown.map((o) => {
                          const lagMin = (new Date(o.receivedAt).getTime() - new Date(o.soldAt).getTime()) / 60000;
                          return (
                            <tr key={o.id} className="clickable" onClick={() => setOpenId(o.id)}>
                              <td className="mono">{o.orderNo}</td>
                              <td>
                                {formatDateTime(o.soldAt)} {lagMin > 5 && <Badge tone="gray" title={`Server nhận lúc ${formatDateTime(o.receivedAt)}`}>đồng bộ sau</Badge>}
                              </td>
                              <td>{o.deviceId}</td>
                              <td className="num">{o.discountTotal ? formatMoney(o.discountTotal) : <span className="muted">—</span>}</td>
                              <td className="num">
                                <b className={o.status === 'voided' ? 'strike' : undefined}>{formatMoney(o.total)}</b>
                              </td>
                              <td>
                                <OrderStatusBadge status={o.status} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          );
        }}
      </AsyncBlock>

      {openId && (
        <OrderDetailModal
          orderId={openId}
          onClose={() => setOpenId(null)}
          onVoided={() => {
            orders.reload();
          }}
        />
      )}
    </>
  );
}

function OrderDetailModal({ orderId, onClose, onVoided }: { orderId: string; onClose: () => void; onVoided: () => void }) {
  const { canManage } = useSession();
  const toast = useToast();
  const confirm = useConfirm();
  const order = useApi(() => api<OrderDetail>(`/orders/${orderId}`), [orderId]);
  const invoices = useApi(() => api<Invoice[]>(`/orders/${orderId}/invoices`), [orderId]);
  const [busy, setBusy] = useState(false);

  const voidOrder = async (o: OrderDetail) => {
    const issued = invoices.data?.some((i) => i.status === 'issued');
    const reason = await confirm({
      title: `Hủy đơn ${o.orderNo}?`,
      message: (
        <>
          <p>
            Đơn <b>{formatMoney(o.total)}</b> sẽ chuyển sang “Đã hủy”, hàng được <b>hoàn lại kho</b> và thao tác được ghi nhật ký.
          </p>
          {issued && (
            <p className="text-red">
              Đơn này đã có hóa đơn điện tử phát hành — sau khi hủy cần lập hóa đơn điều chỉnh/thay thế (xem mục Hóa đơn).
            </p>
          )}
        </>
      ),
      confirmText: 'Hủy đơn',
      danger: true,
      reason: { label: 'Lý do hủy', placeholder: 'vd. Khách đổi ý, nhập nhầm…', minLength: 3 },
    });
    if (reason === null) return;
    setBusy(true);
    try {
      await api(`/orders/${o.id}/void`, { method: 'POST', body: { reason } });
      toast.success(`Đã hủy đơn ${o.orderNo}`);
      order.reload();
      invoices.reload();
      onVoided();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={order.data ? `Đơn ${order.data.orderNo}` : 'Chi tiết đơn'}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Đóng
          </button>
          {canManage && order.data?.status === 'completed' && (
            <button className="btn btn-danger" disabled={busy} onClick={() => voidOrder(order.data!)}>
              Hủy đơn…
            </button>
          )}
        </>
      }
    >
      <AsyncBlock state={order}>
        {(o) => (
          <>
            {o.status === 'voided' && (
              <InfoBox tone="red" title="Đơn đã hủy">
                Lúc {formatDateTime(o.voidedAt)} — lý do: {o.voidReason || '—'}
              </InfoBox>
            )}
            <dl className="meta-grid">
              <div>
                <dt>Trạng thái</dt>
                <dd>
                  <OrderStatusBadge status={o.status} />
                </dd>
              </div>
              <div>
                <dt>Giờ bán (máy POS)</dt>
                <dd>{formatDateTime(o.soldAt)}</dd>
              </div>
              <div>
                <dt>Server nhận</dt>
                <dd>{formatDateTime(o.receivedAt)}</dd>
              </div>
              <div>
                <dt>Quầy</dt>
                <dd>{o.deviceId}</dd>
              </div>
            </dl>

            <table className="table compact">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Sản phẩm</th>
                  <th className="num">SL</th>
                  <th className="num">Đơn giá</th>
                  <th className="num">Giảm</th>
                  <th className="num">Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {o.lines.map((l) => (
                  <tr key={l.id}>
                    <td className="muted">{l.lineNo}</td>
                    <td>
                      {l.productName}
                      <div className="muted small">
                        {l.sku}
                        {Number(l.unitFactor) !== 1 ? ` · ${l.unitName} (= ${formatQty(l.baseQuantity)} đv cơ sở)` : ''}
                        {l.vatRate !== null ? ` · VAT ${Number(l.vatRate)}%` : ''}
                      </div>
                    </td>
                    <td className="num">
                      {formatQty(l.quantity)} {l.unitName}
                    </td>
                    <td className="num">{formatMoney(l.unitPrice)}</td>
                    <td className="num">{l.discount ? formatMoney(l.discount) : '—'}</td>
                    <td className="num">{formatMoney(l.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={5} className="num">
                    Tạm tính
                  </td>
                  <td className="num">{formatMoney(o.subtotal)}</td>
                </tr>
                {o.discountTotal > 0 && (
                  <tr>
                    <td colSpan={5} className="num">
                      Giảm giá đơn
                    </td>
                    <td className="num">−{formatMoney(o.discountTotal)}</td>
                  </tr>
                )}
                <tr>
                  <td colSpan={5} className="num">
                    <b>Tổng cộng</b>
                  </td>
                  <td className="num">
                    <b>{formatMoney(o.total)}</b>
                  </td>
                </tr>
              </tfoot>
            </table>

            <h3 className="subsection">Thanh toán</h3>
            <table className="table compact">
              <tbody>
                {o.payments.map((p) => (
                  <tr key={p.id}>
                    <td>{PAYMENT_LABELS[p.method] ?? p.method}</td>
                    <td className="num">{formatMoney(p.amount)}</td>
                    <td className="muted small">
                      {p.tendered ? `Khách đưa ${formatMoney(p.tendered)}, thối ${formatMoney(p.tendered - p.amount)}` : ''}
                      {p.reference ? `Mã GD: ${p.reference}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h3 className="subsection">Hóa đơn điện tử</h3>
            {invoices.data?.length ? (
              <ul className="plain-list">
                {invoices.data.map((i) => (
                  <li key={i.id}>
                    <InvoiceStatusBadge status={i.status} /> {i.invoiceNo ? `Số ${i.invoiceNo}` : ''} · {formatMoney(i.totalAmount)} ·{' '}
                    <Link href={`/invoices/${i.id}`}>xem chi tiết</Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">{invoices.loading ? 'Đang tải…' : invoices.error ? 'Không tải được hóa đơn' : 'Chưa có hóa đơn'}</p>
            )}
          </>
        )}
      </AsyncBlock>
    </Modal>
  );
}
