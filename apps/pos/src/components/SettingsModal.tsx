import { useState } from 'react';
import { API_URL } from '../api';
import { refreshCatalog } from '../catalog';
import { storage, type PaperWidth } from '../storage';
import { syncStore, toast, useStore } from '../store';
import { retryAllNow } from '../sync';
import { Modal } from './common';

export function SettingsModal(props: {
  storeId: string;
  hasOpenShift: boolean;
  onClose: () => void;
  onDeviceChange: (id: string) => void;
  onChangeStore: () => void;
  onLogout: () => void;
}) {
  const [deviceId, setDeviceId] = useState(storage.getDeviceId());
  const [paper, setPaper] = useState<PaperWidth>(storage.getPaper());
  const { pending } = useStore(syncStore);
  const [loading, setLoading] = useState(false);

  function save() {
    const id = deviceId.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{1,32}$/.test(id)) return toast('Mã quầy chỉ gồm chữ, số, - hoặc _', 'error');
    storage.setPaper(paper);
    if (id !== storage.getDeviceId()) {
      storage.setDeviceId(id);
      props.onDeviceChange(id);
    }
    toast('Đã lưu cài đặt', 'success');
    props.onClose();
  }

  return (
    <Modal
      title="Cài đặt"
      onClose={props.onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={props.onClose}>
            Đóng
          </button>
          <button type="button" className="btn btn-primary" onClick={save}>
            Lưu
          </button>
        </>
      }
    >
      <label className="field">
        <span>Mã quầy (dùng trong số đơn, vd Q1)</span>
        <input
          className="input input-lg"
          value={deviceId}
          disabled={props.hasOpenShift}
          onChange={(e) => setDeviceId(e.target.value)}
          maxLength={32}
        />
        {props.hasOpenShift && <small className="muted">Chốt ca trước khi đổi mã quầy.</small>}
      </label>
      <div className="field">
        <span>Khổ giấy in</span>
        <div className="radio-row">
          {([80, 58] as PaperWidth[]).map((p) => (
            <label key={p} className="radio">
              <input type="radio" name="paper" checked={paper === p} onChange={() => setPaper(p)} /> {p}mm
            </label>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Dữ liệu</span>
        <div className="radio-row">
          <button
            type="button"
            className="btn"
            disabled={loading}
            onClick={async () => {
              setLoading(true);
              const ok = await refreshCatalog(props.storeId);
              setLoading(false);
              toast(ok ? 'Đã tải lại danh mục' : 'Không tải được danh mục (mất mạng?)', ok ? 'success' : 'error');
            }}
          >
            {loading ? 'Đang tải…' : 'Tải lại danh mục'}
          </button>
          <button type="button" className="btn" onClick={() => void retryAllNow()}>
            Đồng bộ đơn ngay ({pending})
          </button>
        </div>
      </div>
      <p className="muted small">Máy chủ: {API_URL}</p>
      <div className="radio-row">
        <button type="button" className="btn" onClick={props.onChangeStore} disabled={props.hasOpenShift}>
          Đổi cửa hàng
        </button>
        <button type="button" className="btn btn-danger-outline" onClick={props.onLogout}>
          Đăng xuất
        </button>
      </div>
      {pending > 0 && <p className="muted small">Còn {pending} đơn chờ đồng bộ — đơn vẫn được giữ trên máy khi đăng xuất và gửi tiếp sau khi đăng nhập lại.</p>}
    </Modal>
  );
}
