/** Danh sách đơn trong ca + "Đơn lỗi" (lỗi 4xx khi đồng bộ — giữ lại để xử lý tay, không bao giờ xóa). */
import { useEffect, useState } from 'react';
import { outboxByShift, outboxByStatus, type OutboxOrder } from '../db';
import { formatVnd } from '../money';
import { reprint } from '../print';
import { syncStore, useStore } from '../store';
import { dismissErrored, resendErrored } from '../sync';
import { Modal, formatTime } from './common';

const STATUS_LABEL: Record<OutboxOrder['status'], string> = {
  pending: 'Chờ đồng bộ',
  synced: 'Đã đồng bộ',
  error: 'Lỗi',
  dismissed: 'Đã xử lý',
};

export function OrdersPanel(props: { shiftId: string | null; initialTab: 'shift' | 'errors'; onClose: () => void }) {
  const [tab, setTab] = useState(props.initialTab);
  const [rows, setRows] = useState<OutboxOrder[]>([]);
  const { outboxRev, errors } = useStore(syncStore);

  useEffect(() => {
    let alive = true;
    const load = tab === 'errors' ? outboxByStatus('error') : props.shiftId ? outboxByShift(props.shiftId) : Promise.resolve([]);
    void load.then((r) => alive && setRows([...r].sort((a, b) => b.createdAt.localeCompare(a.createdAt))));
    return () => {
      alive = false;
    };
  }, [tab, props.shiftId, outboxRev]);

  return (
    <Modal title="Đơn hàng" onClose={props.onClose} wide>
      <div className="tabs">
        <button type="button" className={`tab ${tab === 'shift' ? 'active' : ''}`} onClick={() => setTab('shift')}>
          Đơn trong ca
        </button>
        <button type="button" className={`tab ${tab === 'errors' ? 'active' : ''}`} onClick={() => setTab('errors')}>
          Đơn lỗi {errors ? `(${errors})` : ''}
        </button>
      </div>
      {rows.length === 0 && <p className="muted">{tab === 'errors' ? 'Không có đơn lỗi.' : 'Chưa có đơn nào trong ca.'}</p>}
      <div className="order-list">
        {rows.map((o) => (
          <div key={o.id} className="order-row">
            <div className="or-main">
              <strong>{o.payload.orderNo}</strong>
              <span className="muted"> · {formatTime(o.createdAt)}</span>
              <span className={`badge badge-${o.status}`}>{STATUS_LABEL[o.status]}</span>
              {o.payload.offline && <span className="badge">offline</span>}
              {o.lastError && <div className={o.status === 'error' ? 'error-text' : 'muted small'}>{o.lastError}</div>}
            </div>
            <div className="or-total">{formatVnd(o.receipt.total)}</div>
            <div className="or-actions">
              <button type="button" className="btn" onClick={() => void reprint(o.id)}>
                In lại
              </button>
              {o.status === 'error' && (
                <>
                  <button type="button" className="btn" onClick={() => void resendErrored(o.id)}>
                    Gửi lại
                  </button>
                  <button type="button" className="btn" onClick={() => void resendErrored(o.id, { allowNegativeStock: true })}>
                    Gửi lại (vẫn bán)
                  </button>
                  <button type="button" className="btn btn-danger-outline" onClick={() => void dismissErrored(o.id)}>
                    Đã xử lý
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
