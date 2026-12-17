'use client';

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Modal } from './Modal';

export interface ConfirmOptions {
  title: string;
  message: ReactNode;
  confirmText?: string;
  danger?: boolean;
  /** Bắt buộc nhập lý do (≥ minLength ký tự) */
  reason?: { label: string; placeholder?: string; minLength?: number };
}

/** Trả về null nếu hủy; chuỗi lý do (hoặc '' khi không cần lý do) nếu đồng ý. */
type ConfirmFn = (o: ConfirmOptions) => Promise<string | null>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ opts: ConfirmOptions; resolve: (v: string | null) => void } | null>(null);
  const [reason, setReason] = useState('');

  const confirm = useCallback<ConfirmFn>(
    (opts) =>
      new Promise((resolve) => {
        setReason('');
        setState({ opts, resolve });
      }),
    [],
  );

  const close = (v: string | null) => {
    state?.resolve(v);
    setState(null);
  };

  const min = state?.opts.reason?.minLength ?? 3;
  const reasonOk = !state?.opts.reason || reason.trim().length >= min;

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {state && (
        <Modal
          title={state.opts.title}
          onClose={() => close(null)}
          size="sm"
          footer={
            <>
              <button className="btn" onClick={() => close(null)}>
                Quay lại
              </button>
              <button
                className={`btn ${state.opts.danger ? 'btn-danger' : 'btn-primary'}`}
                disabled={!reasonOk}
                onClick={() => close(reason.trim())}
                autoFocus={!state.opts.reason}
              >
                {state.opts.confirmText ?? 'Đồng ý'}
              </button>
            </>
          }
        >
          <div className="confirm-msg">{state.opts.message}</div>
          {state.opts.reason && (
            <label className="field">
              <span>
                {state.opts.reason.label} <em className="req">*</em>
              </span>
              <textarea
                autoFocus
                rows={3}
                value={reason}
                placeholder={state.opts.reason.placeholder}
                onChange={(e) => setReason(e.target.value)}
              />
              {!reasonOk && reason.length > 0 && <small className="muted">Tối thiểu {min} ký tự</small>}
            </label>
          )}
        </Modal>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm phải nằm trong ConfirmProvider');
  return ctx;
}
