'use client';

import { useState, type FormEvent } from 'react';
import { useConfirm } from '@/components/Confirm';
import { Modal } from '@/components/Modal';
import { useSession } from '@/components/SessionContext';
import { useToast } from '@/components/Toast';
import { Field } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDate, formatMoney, formatQty, parseNum } from '@/lib/format';

export interface WriteOffTarget {
  lotId: string;
  productName: string;
  baseUnit?: string;
  lotCode: string | null;
  expiryDate: string | null;
  quantity: number | string;
  unitCost: number;
  /** Lý do gợi ý sẵn */
  defaultReason?: string;
}

const REASONS = ['Hết hạn sử dụng', 'Hư hỏng, móp méo', 'Hàng lỗi từ NCC', 'Mất / thất thoát'];

/** Hủy hàng theo lô (ghi sổ kho write_off + audit). Bắt buộc lý do, có bước xác nhận. */
export function WriteOffModal({ target, onClose, onDone }: { target: WriteOffTarget; onClose: () => void; onDone: () => void }) {
  const { storeId } = useSession();
  const toast = useToast();
  const confirm = useConfirm();
  const [qty, setQty] = useState(String(Number(target.quantity)));
  const [reason, setReason] = useState(target.defaultReason ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const q = parseNum(qty);
    if (!(q > 0)) return setError('Số lượng hủy phải lớn hơn 0');
    if (q > Number(target.quantity)) return setError(`Không được hủy quá tồn của lô (${formatQty(target.quantity)})`);
    if (reason.trim().length < 3) return setError('Ghi rõ lý do hủy (tối thiểu 3 ký tự)');
    setError(null);
    const ok = await confirm({
      title: 'Xác nhận hủy hàng',
      message: (
        <p>
          Hủy <b>{formatQty(q)} {target.baseUnit}</b> “{target.productName}” (lô {target.lotCode ?? formatDate(target.expiryDate)}), giá vốn khoảng{' '}
          <b>{formatMoney(q * target.unitCost)}</b>. Thao tác được ghi vào sổ kho và nhật ký, không hoàn tác được.
        </p>
      ),
      confirmText: 'Hủy hàng',
      danger: true,
    });
    if (ok === null) return;
    setBusy(true);
    try {
      await api(`/stores/${storeId}/stock/write-offs`, { method: 'POST', body: { lotId: target.lotId, quantity: q, reason: reason.trim() } });
      toast.success(`Đã hủy ${formatQty(q)} ${target.baseUnit ?? ''} ${target.productName}`);
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Hủy hàng theo lô"
      size="sm"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Đóng
          </button>
          <button className="btn btn-danger" form="writeoff-form" disabled={busy}>
            {busy ? 'Đang xử lý…' : 'Hủy hàng…'}
          </button>
        </>
      }
    >
      <form id="writeoff-form" className="form-stack" onSubmit={submit}>
        <div className="info-box info-gray">
          <div>
            <b>{target.productName}</b>
            <br />
            Lô: {target.lotCode ?? '—'} · HSD: {formatDate(target.expiryDate)} · Tồn lô: {formatQty(target.quantity)} {target.baseUnit}
          </div>
        </div>
        <Field label={`Số lượng hủy${target.baseUnit ? ` (${target.baseUnit})` : ''}`} required>
          <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        <Field label="Lý do" required>
          <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <div className="chips">
          {REASONS.map((r) => (
            <button type="button" key={r} className="chip" onClick={() => setReason(r)}>
              {r}
            </button>
          ))}
        </div>
        {error && <div className="form-error">{error}</div>}
      </form>
    </Modal>
  );
}
