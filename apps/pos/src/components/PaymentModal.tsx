/**
 * Thanh toán: tiền mặt (khách đưa + tiền thối), chuyển khoản (mã GD), thẻ, hoặc chia nhiều phương thức.
 * Ràng buộc giống server: Σ amount = tổng đơn; tiền mặt: khách đưa ≥ số tiền mặt.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatNumber, formatVnd } from '../money';
import type { PaymentMethod, PaymentPayload } from '../types';
import { Modal, MoneyInput } from './common';
import { METHOD_LABEL } from './ReceiptPrint';

interface Row {
  method: PaymentMethod;
  amount: number | null;
  tendered: number | null; // chỉ tiền mặt
  reference: string;
}

/** Gợi ý mệnh giá khách hay đưa: đúng tiền, làm tròn lên 10k/50k/100k, 200k, 500k. */
export function quickCash(total: number): number[] {
  const set = new Set<number>([total]);
  for (const step of [10_000, 50_000, 100_000, 200_000, 500_000]) {
    set.add(Math.ceil(total / step) * step);
  }
  return [...set].filter((v) => v >= total && v > 0).sort((a, b) => a - b).slice(0, 5);
}

const METHODS: PaymentMethod[] = ['cash', 'bank_transfer', 'card', 'ewallet'];

export function PaymentModal(props: { total: number; onConfirm: (payments: PaymentPayload[]) => void; onClose: () => void }) {
  const { total } = props;
  const [split, setSplit] = useState(false);
  const [rows, setRows] = useState<Row[]>([{ method: 'cash', amount: total, tendered: null, reference: '' }]);
  const confirmRef = useRef<() => void>(() => {});

  const paid = rows.reduce((s, r) => s + (r.amount ?? 0), 0);
  const remaining = total - paid;

  const errors = useMemo(() => {
    const list: string[] = [];
    if (rows.some((r) => !r.amount || r.amount <= 0)) list.push('Số tiền mỗi phương thức phải lớn hơn 0');
    if (paid !== total) list.push(remaining > 0 ? `Còn thiếu ${formatVnd(remaining)}` : `Thừa ${formatVnd(-remaining)}`);
    for (const r of rows) {
      if (r.method === 'cash' && r.tendered != null && r.amount != null && r.tendered < r.amount) {
        list.push('Khách đưa ít hơn số tiền mặt');
      }
    }
    return list;
  }, [rows, paid, total, remaining]);

  const change = rows.reduce((s, r) => (r.method === 'cash' && r.tendered != null && r.amount != null ? s + Math.max(0, r.tendered - r.amount) : s), 0);
  const valid = errors.length === 0;

  function confirm() {
    if (!valid) return;
    props.onConfirm(
      rows.map((r) => ({
        method: r.method,
        amount: r.amount!,
        // không nhập "khách đưa" = đưa đúng tiền
        tendered: r.method === 'cash' ? (r.tendered ?? r.amount!) : null,
        reference: r.method !== 'cash' && r.reference.trim() ? r.reference.trim() : null,
      })),
    );
  }
  confirmRef.current = confirm;

  // Enter ở bất cứ đâu trong hộp thoại = hoàn tất (nếu hợp lệ); F1–F4 chọn nhanh phương thức
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        confirmRef.current();
      }
      const idx = ['F1', 'F2', 'F3', 'F4'].indexOf(e.key);
      if (idx >= 0 && !split) {
        e.preventDefault();
        selectSingle(METHODS[idx]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function selectSingle(method: PaymentMethod) {
    setSplit(false);
    setRows([{ method, amount: total, tendered: null, reference: '' }]);
  }

  function update(i: number, patch: Partial<Row>) {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  }

  const single = !split ? rows[0] : null;

  return (
    <Modal
      title="Thanh toán"
      onClose={props.onClose}
      wide
      footer={
        <>
          <button type="button" className="btn btn-lg" onClick={props.onClose}>
            Quay lại (Esc)
          </button>
          <button type="button" className="btn btn-primary btn-lg" disabled={!valid} onClick={confirm}>
            Hoàn tất &amp; in (Enter)
          </button>
        </>
      }
    >
      <div className="pay-total">
        <span>Khách cần trả</span>
        <strong>{formatVnd(total)}</strong>
      </div>

      <div className="method-tabs">
        {METHODS.map((m, i) => (
          <button
            key={m}
            type="button"
            className={`btn btn-lg ${single?.method === m ? 'btn-primary' : ''}`}
            onClick={() => selectSingle(m)}
          >
            {METHOD_LABEL[m]} <kbd>F{i + 1}</kbd>
          </button>
        ))}
        <button
          type="button"
          className={`btn btn-lg ${split ? 'btn-primary' : ''}`}
          onClick={() => {
            setSplit(true);
            if (rows.length === 1) setRows([{ ...rows[0] }]);
          }}
        >
          Chia nhiều phương thức
        </button>
      </div>

      {single && single.method === 'cash' && (
        <div className="cash-box">
          <label className="field">
            <span>Khách đưa (để trống = đưa đúng tiền)</span>
            <MoneyInput value={single.tendered} onChange={(v) => update(0, { tendered: v })} autoFocus className="input-xl" />
          </label>
          <div className="quick-cash">
            {quickCash(total).map((v) => (
              <button key={v} type="button" className="btn btn-lg" onClick={() => update(0, { tendered: v })}>
                {formatNumber(v)}
              </button>
            ))}
          </div>
          <div className="change-box">
            <span>Tiền thối</span>
            <strong>{formatVnd(change)}</strong>
          </div>
        </div>
      )}

      {single && single.method !== 'cash' && (
        <label className="field">
          <span>{single.method === 'bank_transfer' ? 'Mã giao dịch chuyển khoản' : 'Mã giao dịch / 4 số cuối thẻ'} (không bắt buộc)</span>
          <input
            className="input input-lg"
            autoFocus
            value={single.reference}
            maxLength={128}
            onChange={(e) => update(0, { reference: e.target.value })}
          />
        </label>
      )}

      {split && (
        <div className="split">
          {rows.map((r, i) => (
            <div key={i} className="split-row">
              <select className="input input-lg" value={r.method} onChange={(e) => update(i, { method: e.target.value as PaymentMethod })}>
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {METHOD_LABEL[m]}
                  </option>
                ))}
              </select>
              <MoneyInput value={r.amount} onChange={(v) => update(i, { amount: v })} className="input-lg" />
              {r.method === 'cash' ? (
                <MoneyInput value={r.tendered} onChange={(v) => update(i, { tendered: v })} placeholder="Khách đưa" className="input-lg" />
              ) : (
                <input
                  className="input input-lg"
                  placeholder="Mã giao dịch"
                  value={r.reference}
                  onChange={(e) => update(i, { reference: e.target.value })}
                />
              )}
              <button
                type="button"
                className="btn btn-icon"
                disabled={rows.length === 1}
                onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                aria-label="Bỏ dòng"
              >
                ×
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn"
            disabled={remaining <= 0}
            onClick={() =>
              setRows((rs) => [
                ...rs,
                { method: rs.some((r) => r.method === 'cash') ? 'bank_transfer' : 'cash', amount: remaining, tendered: null, reference: '' },
              ])
            }
          >
            + Thêm phương thức (còn {formatVnd(Math.max(0, remaining))})
          </button>
          {change > 0 && (
            <div className="change-box">
              <span>Tiền thối</span>
              <strong>{formatVnd(change)}</strong>
            </div>
          )}
        </div>
      )}

      {!valid && <div className="alert alert-warn">{errors[0]}</div>}
    </Modal>
  );
}
