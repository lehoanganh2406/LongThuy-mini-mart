import { useEffect, useState } from 'react';
import type { LocalShift } from '../db';
import { formatVnd } from '../money';
import { closeBlocker, closeShift, openShift, shiftSummary } from '../shift';
import { syncStore, toast, useStore } from '../store';
import { retryAllNow } from '../sync';
import type { ShiftSummary } from '../types';
import { Modal, MoneyInput, formatDateTime } from './common';
import { METHOD_LABEL } from './ReceiptPrint';

/** Chưa có ca → nhập tiền đầu ca. Mở được cả khi offline (đồng bộ sau). */
export function ShiftOpen(props: { storeId: string; storeName: string; deviceId: string }) {
  const [cash, setCash] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const { online } = useStore(syncStore);

  async function submit() {
    setBusy(true);
    try {
      await openShift(props.storeId, props.deviceId, cash ?? 0);
      toast(online ? 'Đã mở ca' : 'Đã mở ca (offline) — sẽ đồng bộ khi có mạng', 'success');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center-screen">
      <div className="card login-card">
        <h1>Mở ca bán hàng</h1>
        <p className="muted">
          {props.storeName} · Quầy {props.deviceId}
        </p>
        <label className="field">
          <span>Tiền đầu ca trong két</span>
          <MoneyInput value={cash} onChange={setCash} autoFocus onEnter={submit} className="input-xl" />
        </label>
        {!online && <div className="alert alert-warn">Đang mất mạng: ca được mở trên máy và tự đồng bộ khi có mạng.</div>}
        <button type="button" className="btn btn-primary btn-lg btn-block" disabled={busy} onClick={submit}>
          Mở ca (Enter)
        </button>
      </div>
    </div>
  );
}

/** Chốt ca: chỉ khi đã đồng bộ hết đơn của ca → tiền mặt dự kiến của server mới đúng. */
export function CloseShiftModal(props: { shift: LocalShift; onClose: () => void; onClosed: () => void }) {
  const { outboxRev, online } = useStore(syncStore);
  const [blocker, setBlocker] = useState<string | null | undefined>(undefined);
  const [summary, setSummary] = useState<ShiftSummary | null>(null);
  const [counted, setCounted] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [result, setResult] = useState<ShiftSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // kiểm tra lại mỗi khi outbox thay đổi (đơn vừa đồng bộ xong...)
  useEffect(() => {
    let alive = true;
    void closeBlocker(props.shift).then((b) => alive && setBlocker(b));
    return () => {
      alive = false;
    };
  }, [props.shift, outboxRev, online]);

  useEffect(() => {
    if (blocker !== null || summary) return;
    shiftSummary(props.shift.id)
      .then(setSummary)
      .catch((e: Error) => setError(e.message));
  }, [blocker, summary, props.shift.id]);

  async function submit() {
    if (counted == null) return;
    setBusy(true);
    setError(null);
    try {
      // kiểm tra lần cuối ngay trước khi chốt
      const b = await closeBlocker(props.shift);
      if (b) {
        setBlocker(b);
        return;
      }
      setResult(await closeShift(props.shift, counted, note.trim()));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    const diff = result.difference ?? 0;
    return (
      <Modal
        title="Đã chốt ca"
        onClose={props.onClosed}
        footer={
          <button type="button" className="btn btn-primary btn-lg" onClick={props.onClosed} autoFocus>
            Xong
          </button>
        }
      >
        <SummaryTable s={result} />
        <div className={`diff ${diff === 0 ? 'diff-ok' : 'diff-bad'}`}>
          Chênh lệch: {diff > 0 ? '+' : ''}
          {formatVnd(diff)} {diff === 0 ? '(khớp)' : diff > 0 ? '(thừa)' : '(thiếu)'}
        </div>
      </Modal>
    );
  }

  const diff = summary && counted != null ? counted - summary.expectedCash : null;

  return (
    <Modal
      title="Chốt ca"
      onClose={props.onClose}
      footer={
        <>
          <button type="button" className="btn btn-lg" onClick={props.onClose}>
            Đóng
          </button>
          <button type="button" className="btn btn-primary btn-lg" disabled={!summary || counted == null || busy || !!blocker} onClick={submit}>
            Chốt ca
          </button>
        </>
      }
    >
      <p className="muted">
        Ca mở lúc {formatDateTime(props.shift.openedAt)} · Tiền đầu ca {formatVnd(props.shift.openingCash)}
      </p>
      {blocker === undefined && <p>Đang kiểm tra…</p>}
      {blocker && (
        <div className="alert alert-warn">
          <strong>Chưa chốt ca được.</strong> {blocker}
          {online && (
            <div>
              <button type="button" className="btn" onClick={() => void retryAllNow()}>
                Đồng bộ ngay
              </button>
            </div>
          )}
        </div>
      )}
      {summary && !blocker && (
        <>
          <SummaryTable s={summary} />
          <label className="field">
            <span>Tiền mặt đếm thực tế trong két</span>
            <MoneyInput value={counted} onChange={setCounted} autoFocus className="input-xl" onEnter={submit} />
          </label>
          {diff != null && (
            <div className={`diff ${diff === 0 ? 'diff-ok' : 'diff-bad'}`}>
              Chênh lệch: {diff > 0 ? '+' : ''}
              {formatVnd(diff)} {diff === 0 ? '(khớp)' : diff > 0 ? '(thừa)' : '(thiếu)'}
            </div>
          )}
          <label className="field">
            <span>Ghi chú (nếu lệch tiền)</span>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        </>
      )}
      {error && <div className="alert alert-error">{error}</div>}
    </Modal>
  );
}

function SummaryTable({ s }: { s: ShiftSummary }) {
  return (
    <table className="summary">
      <tbody>
        <tr>
          <td>Số đơn</td>
          <td className="num">
            {s.orders.completed}
            {s.orders.voided ? ` (+${s.orders.voided} đã hủy)` : ''}
          </td>
        </tr>
        <tr>
          <td>Doanh thu</td>
          <td className="num">{formatVnd(s.revenue)}</td>
        </tr>
        {Object.entries(s.byMethod).map(([m, v]) => (
          <tr key={m}>
            <td>&nbsp;&nbsp;{METHOD_LABEL[m as keyof typeof METHOD_LABEL] ?? m}</td>
            <td className="num">{formatVnd(v ?? 0)}</td>
          </tr>
        ))}
        <tr>
          <td>Tiền đầu ca</td>
          <td className="num">{formatVnd(s.shift.openingCash)}</td>
        </tr>
        <tr className="strong">
          <td>Tiền mặt dự kiến trong két</td>
          <td className="num">{formatVnd(s.expectedCash)}</td>
        </tr>
      </tbody>
    </table>
  );
}
