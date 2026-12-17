import { dismissToast, syncStore, toastStore, useStore } from '../store';
import { formatTime } from './common';

/** Thanh trạng thái: mạng, số đơn chờ đồng bộ, đơn lỗi, lần tải danh mục gần nhất. */
export function SyncIndicators(props: { onSyncNow: () => void; onShowErrors: () => void }) {
  const s = useStore(syncStore);
  const status = !s.online ? 'offline' : !s.reachable ? 'unreachable' : 'online';
  const label = { offline: 'Mất mạng — bán offline', unreachable: 'Không kết nối được máy chủ', online: 'Đang online' }[status];
  return (
    <div className="indicators">
      <span className={`pill pill-${status}`}>
        <span className="dot" /> {label}
      </span>
      <button
        type="button"
        className={`pill ${s.pending ? 'pill-warn' : 'pill-ok'}`}
        onClick={props.onSyncNow}
        title="Bấm để đồng bộ ngay"
      >
        {s.syncing ? '⟳ ' : ''}Chờ đồng bộ: {s.pending}
      </button>
      {s.errors > 0 && (
        <button type="button" className="pill pill-error" onClick={props.onShowErrors}>
          Đơn lỗi: {s.errors}
        </button>
      )}
      <span className={`pill ${s.catalogSyncedAt ? '' : 'pill-error'}`} title="Danh mục lưu trên máy để tra mã khi mất mạng">
        Danh mục: {s.catalogSyncedAt ? `${formatTime(s.catalogSyncedAt)} · ${s.catalogCount} SP` : 'chưa tải'}
      </span>
    </div>
  );
}

export function Toasts() {
  const { toasts } = useStore(toastStore);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.kind}`} onClick={() => dismissToast(t.id)}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
