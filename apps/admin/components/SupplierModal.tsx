'use client';

import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '@/lib/api';
import type { Supplier } from '@/lib/types';
import { Modal } from './Modal';
import { Field } from './ui';

export function SupplierModal({ onClose, onCreated }: { onClose: () => void; onCreated: (s: Supplier) => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [taxCode, setTaxCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setBusy(true);
    setError(null);
    try {
      const body: Record<string, string> = { name: name.trim() };
      if (phone.trim()) body.phone = phone.trim();
      if (taxCode.trim()) body.taxCode = taxCode.trim();
      onCreated(await api<Supplier>('/suppliers', { method: 'POST', body }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Thêm nhà cung cấp"
      size="sm"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Hủy
          </button>
          <button className="btn btn-primary" form="supplier-form" disabled={busy || !name.trim()}>
            {busy ? 'Đang lưu…' : 'Thêm'}
          </button>
        </>
      }
    >
      <form id="supplier-form" onSubmit={submit} className="form-stack">
        <Field label="Tên nhà cung cấp" required>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Số điện thoại">
          <input value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <Field label="Mã số thuế">
          <input value={taxCode} onChange={(e) => setTaxCode(e.target.value)} />
        </Field>
        {error && <div className="form-error">{error}</div>}
      </form>
    </Modal>
  );
}
