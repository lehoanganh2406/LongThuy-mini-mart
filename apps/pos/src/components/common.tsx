/** Thành phần dùng chung: Modal, ô nhập tiền, hook trạng thái mạng... */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { formatNumber, parseMoney } from '../money';

/** Ngăn xếp modal đang mở: chỉ modal trên cùng nhận Esc; màn bán hàng bỏ qua phím tắt khi có modal. */
const modalStack: number[] = [];
let modalSeq = 0;
export function isModalOpen() {
  return modalStack.length > 0;
}

export function Modal(props: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** Esc đóng modal (mặc định có) */
  closeOnEsc?: boolean;
}) {
  const { onClose, closeOnEsc = true } = props;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const id = ++modalSeq;
    modalStack.push(id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || modalStack[modalStack.length - 1] !== id) return;
      e.preventDefault();
      if (closeOnEsc) closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      modalStack.splice(modalStack.indexOf(id), 1);
    };
  }, [closeOnEsc]);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${props.wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={props.title}>
        <div className="modal-head">
          <h2>{props.title}</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Đóng">
            ×
          </button>
        </div>
        <div className="modal-body">{props.children}</div>
        {props.footer && <div className="modal-foot">{props.footer}</div>}
      </div>
    </div>
  );
}

/** Ô nhập tiền: hiển thị "500.000", giá trị là số nguyên VND. */
export function MoneyInput(props: {
  value: number | null;
  onChange: (v: number | null) => void;
  autoFocus?: boolean;
  placeholder?: string;
  className?: string;
  onEnter?: () => void;
  id?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (props.autoFocus) {
      ref.current?.focus();
      ref.current?.select();
    }
  }, [props.autoFocus]);
  return (
    <input
      id={props.id}
      ref={ref}
      className={`input money ${props.className ?? ''}`}
      inputMode="numeric"
      placeholder={props.placeholder ?? '0'}
      value={props.value == null ? '' : formatNumber(props.value)}
      onChange={(e) => {
        const raw = e.target.value;
        props.onChange(raw.replace(/\D/g, '') === '' ? null : parseMoney(raw));
      }}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && props.onEnter) {
          e.preventDefault();
          props.onEnter();
        }
      }}
    />
  );
}

/** Hộp thoại nhập một giá trị (số lượng / giảm giá). */
export function PromptModal(props: {
  title: string;
  label: string;
  initial: string;
  money?: boolean;
  hint?: string;
  onSubmit: (value: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(props.initial);
  const [money, setMoney] = useState<number | null>(props.money ? Number(props.initial) || 0 : null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);
  const submit = () => props.onSubmit(props.money ? String(money ?? 0) : text);
  return (
    <Modal
      title={props.title}
      onClose={props.onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={props.onClose}>
            Hủy (Esc)
          </button>
          <button type="button" className="btn btn-primary" onClick={submit}>
            Xác nhận (Enter)
          </button>
        </>
      }
    >
      <label className="field">
        <span>{props.label}</span>
        {props.money ? (
          <MoneyInput value={money} onChange={setMoney} autoFocus onEnter={submit} className="input-lg" />
        ) : (
          <input
            ref={inputRef}
            className="input input-lg"
            inputMode="decimal"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                submit();
              }
            }}
          />
        )}
      </label>
      {props.hint && <p className="muted">{props.hint}</p>}
    </Modal>
  );
}

export function ConfirmModal(props: {
  title: string;
  message: ReactNode;
  confirmText: string;
  cancelText?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => okRef.current?.focus(), []);
  return (
    <Modal
      title={props.title}
      onClose={props.onCancel}
      footer={
        <>
          <button type="button" className="btn" onClick={props.onCancel}>
            {props.cancelText ?? 'Không (Esc)'}
          </button>
          <button
            ref={okRef}
            type="button"
            className={`btn ${props.danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={props.onConfirm}
          >
            {props.confirmText}
          </button>
        </>
      }
    >
      <div className="confirm-msg">{props.message}</div>
    </Modal>
  );
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/** Tiếng "bíp" báo lỗi quét (không cần file âm thanh). */
let audioCtx: AudioContext | null = null;
export function beepError() {
  try {
    audioCtx ??= new AudioContext();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = 220;
    gain.gain.value = 0.15;
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.25);
  } catch {
    /* trình duyệt chặn âm thanh — bỏ qua */
  }
}
