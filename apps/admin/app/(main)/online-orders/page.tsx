'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useConfirm } from '@/components/Confirm';
import { Modal } from '@/components/Modal';
import { useSession } from '@/components/SessionContext';
import { useToast } from '@/components/Toast';
import { AsyncBlock, Badge, InfoBox, PageHeader, type Tone } from '@/components/ui';
import { api, ApiError, errorMessage } from '@/lib/api';
import { formatDateTime, formatMoney, formatQty } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import type { OnlineOrder, OnlineOrderCounts, OnlineOrderDetail, OnlineOrderStatus } from '@/lib/types';

const ONLINE_STATUS: Record<OnlineOrderStatus, { label: string; tone: Tone }> = {
  new: { label: 'Mới — chờ xác nhận', tone: 'blue' },
  confirmed: { label: 'Đã xác nhận', tone: 'purple' },
  delivering: { label: 'Đang giao', tone: 'amber' },
  completed: { label: 'Hoàn tất', tone: 'green' },
  cancelled: { label: 'Đã hủy', tone: 'gray' },
};

type Filter = '' | OnlineOrderStatus;

/**
 * Đơn khách đặt qua website. Xác nhận = đã soạn hàng → hệ thống ghi đơn bán (trừ kho FEFO, hóa đơn điện tử).
 * Trang tự làm mới mỗi 30 giây.
 */
export default function OnlineOrdersPage() {
  const { storeId } = useSession();
  const [filter, setFilter] = useState<Filter>('new');
  const [openId, setOpenId] = useState<string | null>(null);
  const list = useApi(() => api<OnlineOrder[]>(`/stores/${storeId}/online-orders`, { query: { status: filter || undefined } }), [storeId, filter]);
  const counts = useApi(() => api<OnlineOrderCounts>(`/stores/${storeId}/online-orders/counts`), [storeId]);

  useEffect(() => {
    const t = setInterval(() => (list.reload(), counts.reload()), 30_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, filter]);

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
        title="Đơn online"
        subtitle="Đơn khách đặt trên website. Xác nhận khi đã soạn đủ hàng — hệ thống tự trừ kho và phát hành hóa đơn."
        actions={
          <button className="btn" onClick={() => (list.reload(), counts.reload())}>
            Làm mới
          </button>
        }
      />
      <div className="chips toolbar">
        {chip('new', 'Mới', c.new, 'blue')}
        {chip('confirmed', 'Đã xác nhận', c.confirmed)}
        {chip('delivering', 'Đang giao', c.delivering, 'amber')}
        {chip('completed', 'Hoàn tất')}
        {chip('cancelled', 'Đã hủy')}
        {chip('', 'Tất cả')}
      </div>

      <div className="card no-pad">
        <AsyncBlock state={list}>
          {(rows) =>
            rows.length === 0 ? (
              <div className="state empty">{filter === 'new' ? 'Không có đơn mới 🎉' : 'Không có đơn'}</div>
            ) : (
              <div className="table-wrap">
                <table className="table hover">
                  <thead>
                    <tr>
                      <th>Đặt lúc</th>
                      <th>Mã đơn</th>
                      <th>Khách hàng</th>
                      <th>Nhận hàng</th>
                      <th>Thanh toán</th>
                      <th className="num">Tổng tiền</th>
                      <th>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((o) => (
                      <tr key={o.id} className="clickable" onClick={() => setOpenId(o.id)}>
                        <td>{formatDateTime(o.createdAt)}</td>
                        <td className="mono">{o.code}</td>
                        <td>
                          <strong>{o.customerName}</strong>
                          <div className="muted">{o.phone}</div>
                        </td>
                        <td>{o.fulfillment === 'delivery' ? <span title={o.address ?? ''}>🛵 Giao tận nơi</span> : '🏪 Đến lấy'}</td>
                        <td>{o.paymentMethod === 'cod' ? 'Tiền mặt khi nhận' : 'Chuyển khoản'}</td>
                        <td className="num">{formatMoney(o.total)}</td>
                        <td>
                          <Badge tone={ONLINE_STATUS[o.status].tone}>{ONLINE_STATUS[o.status].label}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </AsyncBlock>
      </div>

      {openId && (
        <OnlineOrderModal
          id={openId}
          onClose={() => setOpenId(null)}
          onChanged={() => (list.reload(), counts.reload())}
        />
      )}
    </>
  );
}

function OnlineOrderModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { canManage } = useSession();
  const confirm = useConfirm();
  const toast = useToast();
  const detail = useApi(() => api<OnlineOrderDetail>(`/online-orders/${id}`), [id]);
  const [busy, setBusy] = useState(false);

  const act = async (path: string, body: unknown, success: string) => {
    setBusy(true);
    try {
      await api(`/online-orders/${id}/${path}`, { method: 'POST', body });
      toast.success(success);
      detail.reload();
      onChanged();
    } catch (e) {
      // Hàng vừa bị bán ở quầy → hỏi có vẫn ghi nhận không (tồn âm = cảnh báo lệch kho)
      if (path === 'confirm' && e instanceof ApiError && (e.body as { code?: string })?.code === 'INSUFFICIENT_STOCK') {
        const b = e.body as { available: string; requested: string };
        const ok = await confirm({
          title: 'Không đủ tồn kho',
          message: `Hệ thống chỉ còn ${formatQty(b.available)} (cần ${formatQty(b.requested)}). Nếu thực tế đã soạn đủ hàng, bạn có thể vẫn xác nhận — tồn kho sẽ âm và hiện cảnh báo lệch kho.`,
          confirmText: 'Vẫn xác nhận',
          danger: true,
        });
        if (ok !== null) await act('confirm', { allowNegativeStock: true }, success);
      } else {
        toast.error(errorMessage(e));
      }
    } finally {
      setBusy(false);
    }
  };

  const o = detail.data;
  return (
    <Modal
      title={o ? `Đơn online ${o.code}` : 'Đơn online'}
      onClose={onClose}
      size="lg"
      footer={
        o && (
          <>
            {o.status !== 'completed' && o.status !== 'cancelled' && (o.status === 'new' || canManage) && (
              <button
                className="btn btn-danger"
                disabled={busy}
                onClick={async () => {
                  const reason = await confirm({
                    title: `Hủy đơn ${o.code}?`,
                    message: o.salesOrderId ? 'Đơn đã ghi nhận bán: hủy sẽ hoàn kho và xử lý hóa đơn như hủy đơn ở quầy.' : 'Khách sẽ thấy đơn bị hủy kèm lý do khi tra cứu.',
                    confirmText: 'Hủy đơn',
                    danger: true,
                    reason: { label: 'Lý do (khách sẽ thấy)', placeholder: 'VD: Hết hàng, khách không nghe máy…', minLength: 3 },
                  });
                  if (reason) await act('cancel', { reason }, 'Đã hủy đơn');
                }}
              >
                Hủy đơn
              </button>
            )}
            <span className="spacer" />
            {o.status === 'new' && (
              <button className="btn btn-primary" disabled={busy} onClick={() => act('confirm', {}, 'Đã xác nhận — đã trừ kho, hóa đơn sẽ được phát hành')}>
                Xác nhận (đã soạn đủ hàng)
              </button>
            )}
            {o.status === 'confirmed' && o.fulfillment === 'delivery' && (
              <button className="btn btn-primary" disabled={busy} onClick={() => act('deliver', {}, 'Đã chuyển sang đang giao')}>
                Bắt đầu giao
              </button>
            )}
            {(o.status === 'delivering' || (o.status === 'confirmed' && o.fulfillment === 'pickup')) && (
              <button className="btn btn-primary" disabled={busy} onClick={() => act('complete', {}, 'Đơn đã hoàn tất')}>
                {o.fulfillment === 'pickup' ? 'Khách đã nhận hàng' : 'Đã giao xong'}
              </button>
            )}
          </>
        )
      }
    >
      <AsyncBlock state={detail}>
        {(d) => (
          <div className="form-stack">
            <div className="badges">
              <Badge tone={ONLINE_STATUS[d.status].tone}>{ONLINE_STATUS[d.status].label}</Badge>
              <Badge tone="gray">{d.fulfillment === 'delivery' ? 'Giao tận nơi' : 'Đến lấy tại cửa hàng'}</Badge>
              <Badge tone="gray">{d.paymentMethod === 'cod' ? 'Tiền mặt khi nhận' : 'Chuyển khoản'}</Badge>
            </div>
            {d.status === 'new' && (
              <InfoBox tone="blue">Gọi xác nhận với khách, soạn hàng, rồi bấm “Xác nhận”. Lúc đó hệ thống mới trừ kho và phát hành hóa đơn.</InfoBox>
            )}
            {d.paymentMethod === 'bank_transfer' && d.status === 'new' && (
              <InfoBox tone="amber">Khách chọn chuyển khoản với nội dung <b className="mono">{d.code}</b> — kiểm tra tài khoản trước khi giao.</InfoBox>
            )}
            {d.cancelReason && <InfoBox tone="red">Lý do hủy: {d.cancelReason}</InfoBox>}
            <div className="form-grid">
              <div>
                <div className="muted">Khách hàng</div>
                <strong>{d.customerName}</strong> · <a href={`tel:${d.phone}`}>{d.phone}</a>
              </div>
              <div className="span-2">
                <div className="muted">{d.fulfillment === 'delivery' ? 'Địa chỉ giao' : 'Nhận hàng'}</div>
                {d.address ?? 'Đến lấy tại cửa hàng'}
              </div>
              {d.note && (
                <div className="span-2">
                  <div className="muted">Ghi chú của khách</div>
                  {d.note}
                </div>
              )}
              <div>
                <div className="muted">Đặt lúc</div>
                {formatDateTime(d.createdAt)}
              </div>
              {d.confirmedAt && (
                <div>
                  <div className="muted">Xác nhận lúc</div>
                  {formatDateTime(d.confirmedAt)}
                </div>
              )}
              {d.salesOrderId && (
                <div>
                  <div className="muted">Đơn bán</div>
                  <Link href={`/orders?id=${d.salesOrderId}`} className="mono">
                    WEB-{d.code}
                  </Link>
                </div>
              )}
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Sản phẩm</th>
                    <th>ĐVT</th>
                    <th className="num">SL</th>
                    <th className="num">Đơn giá</th>
                    <th className="num">Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {d.lines.map((l) => (
                    <tr key={l.id}>
                      <td>{l.name}</td>
                      <td>{l.unitName}</td>
                      <td className="num">{formatQty(l.quantity)}</td>
                      <td className="num">{formatMoney(l.unitPrice)}</td>
                      <td className="num">{formatMoney(l.lineTotal)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={4} className="num">
                      <strong>Tổng cộng</strong>
                    </td>
                    <td className="num">
                      <strong>{formatMoney(d.total)}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </AsyncBlock>
    </Modal>
  );
}
