/** Khung POS sau khi đăng nhập: thanh trên cùng (cửa hàng, ca, trạng thái đồng bộ) + màn bán / mở ca. */
import { useCallback, useEffect, useState } from 'react';
import { preloadCatalog } from '../catalog';
import { openLocalShift, outboxByShift, type LocalShift } from '../db';
import { formatVnd } from '../money';
import { reprint } from '../print';
import { storage, type Session } from '../storage';
import { syncStore, toast, useStore } from '../store';
import { retryAllNow, startSync, stopSync } from '../sync';
import type { StoreRef } from '../types';
import { formatTime, isModalOpen } from './common';
import { OrdersPanel } from './OrdersPanel';
import { SellScreen } from './SellScreen';
import { SettingsModal } from './SettingsModal';
import { CloseShiftModal, ShiftOpen } from './Shift';
import { SyncIndicators } from './StatusBar';

type Panel = { kind: 'orders'; tab: 'shift' | 'errors' } | { kind: 'close'; shift: LocalShift } | { kind: 'settings' } | null;

export function PosShell(props: { session: Session; store: StoreRef; onLogout: () => void; onChangeStore: () => void }) {
  const { store, session } = props;
  const [deviceId, setDeviceId] = useState(storage.getDeviceId());
  const [shift, setShift] = useState<LocalShift | null | undefined>(undefined);
  const [panel, setPanel] = useState<Panel>(null);
  const [lastOrderId, setLastOrderId] = useState<string | null>(null);
  const { shiftRev } = useStore(syncStore);

  // Khởi động: danh mục cache → làm mới; hàng đợi đồng bộ chạy suốt phiên
  useEffect(() => {
    void preloadCatalog(store.id);
    startSync({ storeId: store.id, deviceId });
    return () => stopSync();
  }, [store.id, deviceId]);

  // Ca hiện tại của quầy (đọc lại khi sync đổi ca: đồng bộ xong / nhận ca server / chốt ca)
  useEffect(() => {
    let alive = true;
    void openLocalShift(store.id, deviceId).then((s) => alive && setShift(s ?? null));
    return () => {
      alive = false;
    };
  }, [store.id, deviceId, shiftRev]);

  // Đơn gần nhất của ca để "In lại" sau khi tải lại trang
  useEffect(() => {
    if (!shift || lastOrderId) return;
    void outboxByShift(shift.id).then((rows) => {
      const last = rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (last) setLastOrderId(last.id);
    });
  }, [shift, lastOrderId]);

  const doReprint = useCallback(async () => {
    if (!lastOrderId || !(await reprint(lastOrderId))) toast('Chưa có hóa đơn để in lại', 'info');
  }, [lastOrderId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isModalOpen() || e.defaultPrevented) return;
      if (e.key === 'F8') {
        e.preventDefault();
        void doReprint();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doReprint]);

  return (
    <div className="shell">
      <header className="topbar">
        <div className="tb-left">
          <strong>{store.name}</strong>
          <span className="muted">
            Quầy {deviceId} · {session.user.fullName}
          </span>
          {shift && (
            <span className="muted" title={shift.synced ? 'Ca đã đồng bộ' : 'Ca mở offline, chờ đồng bộ'}>
              Ca từ {formatTime(shift.openedAt)} · đầu ca {formatVnd(shift.openingCash)}
              {!shift.synced && <span className="badge badge-pending">chưa đồng bộ</span>}
              {shift.lastError && <span className="badge badge-error" title={shift.lastError}>lỗi ca</span>}
            </span>
          )}
        </div>
        <SyncIndicators onSyncNow={() => void retryAllNow()} onShowErrors={() => setPanel({ kind: 'orders', tab: 'errors' })} />
        <div className="tb-right">
          <button type="button" className="btn" onClick={() => setPanel({ kind: 'orders', tab: 'shift' })}>
            Đơn hàng
          </button>
          <button type="button" className="btn" onClick={() => void doReprint()} disabled={!lastOrderId}>
            In lại <kbd>F8</kbd>
          </button>
          {shift && (
            <button type="button" className="btn" onClick={() => setPanel({ kind: 'close', shift })}>
              Chốt ca
            </button>
          )}
          <button type="button" className="btn" onClick={() => setPanel({ kind: 'settings' })} aria-label="Cài đặt">
            ⚙ Cài đặt
          </button>
        </div>
      </header>

      <main className="shell-main">
        {shift === undefined ? null : shift ? (
          <SellScreen
            key={shift.id}
            storeId={store.id}
            storeName={store.name}
            deviceId={deviceId}
            cashierName={session.user.fullName}
            shift={shift}
            onCheckedOut={(o) => setLastOrderId(o.id)}
          />
        ) : (
          <ShiftOpen storeId={store.id} storeName={store.name} deviceId={deviceId} />
        )}
      </main>

      {panel?.kind === 'orders' && <OrdersPanel shiftId={shift?.id ?? null} initialTab={panel.tab} onClose={() => setPanel(null)} />}
      {/* giữ ca trong panel: sau khi chốt, `shift` thành null nhưng vẫn cần hiện kết quả chốt ca */}
      {panel?.kind === 'close' && (
        <CloseShiftModal
          shift={panel.shift}
          onClose={() => setPanel(null)}
          onClosed={() => {
            setPanel(null);
            setLastOrderId(null);
            setShift(null);
          }}
        />
      )}
      {panel?.kind === 'settings' && (
        <SettingsModal
          storeId={store.id}
          hasOpenShift={!!shift}
          onClose={() => setPanel(null)}
          onDeviceChange={setDeviceId}
          onChangeStore={props.onChangeStore}
          onLogout={props.onLogout}
        />
      )}
    </div>
  );
}
