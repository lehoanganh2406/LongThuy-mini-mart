'use client';

import { useState, type FormEvent } from 'react';
import { useConfirm } from '@/components/Confirm';
import { Modal } from '@/components/Modal';
import { useSession } from '@/components/SessionContext';
import { useToast } from '@/components/Toast';
import { Field, InfoBox } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatQty, parseNum } from '@/lib/format';
import type { Product } from '@/lib/types';

/** Điều chỉnh tồn: nhập tồn đầu kỳ (+) hoặc sửa sai (±). Ghi bút toán bù, không sửa lịch sử. */
export function AdjustModal({ product, currentQty, onClose, onDone }: { product: Product; currentQty: string; onClose: () => void; onDone: () => void }) {
  const { storeId } = useSession();
  const toast = useToast();
  const confirm = useConfirm();
  const [direction, setDirection] = useState<'in' | 'out'>('in');
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [lotCode, setLotCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const q = parseNum(qty);
    if (!(q > 0)) return setError('Nhập số lượng lớn hơn 0');
    if (reason.trim().length < 3) return setError('Ghi rõ lý do điều chỉnh (tối thiểu 3 ký tự)');
    if (direction === 'in' && product.tracksExpiry && !expiryDate) return setError('Sản phẩm theo dõi hạn dùng: cần nhập hạn dùng cho lô mới');
    const cost = unitCost.trim() ? parseNum(unitCost) : undefined;
    if (cost !== undefined && !(cost >= 0)) return setError('Giá vốn không hợp lệ');
    setError(null);

    const delta = direction === 'in' ? q : -q;
    const ok = await confirm({
      title: 'Xác nhận điều chỉnh tồn',
      message: (
        <p>
          {direction === 'in' ? 'Cộng' : 'Trừ'} <b>{formatQty(q)} {product.baseUnit}</b> “{product.name}”. Tồn hiện tại {formatQty(currentQty)} → dự kiến{' '}
          <b>{formatQty(Number(currentQty) + delta)}</b>. Bút toán được ghi vào sổ kho và nhật ký.
        </p>
      ),
      confirmText: 'Điều chỉnh',
      danger: direction === 'out',
    });
    if (ok === null) return;

    setBusy(true);
    try {
      const body: Record<string, unknown> = { productId: product.id, quantity: delta, reason: reason.trim() };
      if (direction === 'in') {
        if (cost !== undefined) body.unitCost = Math.round(cost);
        if (expiryDate) body.expiryDate = expiryDate;
        if (lotCode.trim()) body.lotCode = lotCode.trim();
      }
      await api(`/stores/${storeId}/stock/adjustments`, { method: 'POST', body });
      toast.success(`Đã điều chỉnh tồn ${product.name}`);
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`Điều chỉnh tồn: ${product.name}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Đóng
          </button>
          <button className={`btn ${direction === 'out' ? 'btn-danger' : 'btn-primary'}`} form="adjust-form" disabled={busy}>
            {busy ? 'Đang lưu…' : 'Điều chỉnh…'}
          </button>
        </>
      }
    >
      <form id="adjust-form" className="form-stack" onSubmit={submit}>
        <InfoBox tone="blue">
          Dùng để nhập <b>tồn đầu kỳ</b> khi bắt đầu dùng hệ thống, hoặc <b>sửa sai</b> sau khi đếm lại. Sổ kho chỉ ghi thêm: điều chỉnh tạo một bút toán bù, lịch sử cũ vẫn
          giữ nguyên. Hàng hết hạn/hư hỏng nên dùng “Hủy hàng” theo lô.
        </InfoBox>
        <div className="segmented">
          <button type="button" className={direction === 'in' ? 'active' : ''} onClick={() => setDirection('in')}>
            + Tăng tồn (tồn đầu kỳ / thiếu sổ)
          </button>
          <button type="button" className={direction === 'out' ? 'active' : ''} onClick={() => setDirection('out')}>
            − Giảm tồn (thừa sổ)
          </button>
        </div>
        <div className="form-grid">
          <Field label={`Số lượng (${product.baseUnit})`} required hint={`Tồn hiện tại: ${formatQty(currentQty)}`}>
            <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus />
          </Field>
          {direction === 'in' && (
            <>
              <Field label="Giá vốn / đơn vị" hint="Trống = 0đ">
                <input inputMode="numeric" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} />
              </Field>
              <Field label="Hạn dùng" required={product.tracksExpiry}>
                <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
              </Field>
              <Field label="Mã lô">
                <input value={lotCode} onChange={(e) => setLotCode(e.target.value)} placeholder="tùy chọn" />
              </Field>
            </>
          )}
        </div>
        {direction === 'out' && <p className="muted small">Giảm tồn sẽ trừ theo lô hết hạn trước (FEFO).</p>}
        <Field label="Lý do" required>
          <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="vd. Tồn đầu kỳ ngày 17/12; Kiểm đếm lại kệ A…" />
        </Field>
        {error && <div className="form-error">{error}</div>}
      </form>
    </Modal>
  );
}
