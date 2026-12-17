'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage } from '@/lib/api';
import { ROLE_LABELS } from '@/lib/format';
import { loadSession, loadStoreId, saveSession, saveStoreId, type Session } from '@/lib/session';
import type { LoginResponse } from '@/lib/types';

const LAST_TENANT = 'admin.lastTenant';

export default function LoginPage() {
  const router = useRouter();
  const [tenant, setTenant] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<Session | null>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('expired')) setNotice('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
    try {
      setTenant(localStorage.getItem(LAST_TENANT) ?? '');
    } catch {
      /* bỏ qua */
    }
    if (loadSession()) router.replace('/');
  }, [router]);

  const finish = (s: Session, storeId: string) => {
    saveSession(s);
    saveStoreId(storeId);
    router.replace('/');
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<LoginResponse>('/auth/login', {
        method: 'POST',
        body: { tenant: tenant.trim(), username: username.trim(), password },
        noAuthRedirect: true,
      });
      if (!res.stores.length) {
        setError('Tài khoản chưa được gán cửa hàng nào.');
        return;
      }
      try {
        localStorage.setItem(LAST_TENANT, tenant.trim());
      } catch {
        /* bỏ qua */
      }
      const s: Session = { ...res, tenant: tenant.trim(), username: username.trim() };
      if (res.stores.length === 1) return finish(s, res.stores[0].id);
      setPending(s);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const lastStore = loadStoreId();

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="brand login-brand">
          <span className="brand-logo">LT</span>
          <div>
            <div className="brand-name">LongThuy Mart</div>
            <div className="brand-sub">Trang quản lý cửa hàng</div>
          </div>
        </div>

        {!pending ? (
          <form onSubmit={onSubmit} className="form-stack">
            {notice && <div className="info-box info-amber">{notice}</div>}
            <label className="field">
              <span>Mã cửa hàng (tenant)</span>
              <input value={tenant} onChange={(e) => setTenant(e.target.value)} required autoFocus={!tenant} placeholder="vd. demo" />
            </label>
            <label className="field">
              <span>Tên đăng nhập</span>
              <input value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus={!!tenant} autoComplete="username" />
            </label>
            <label className="field">
              <span>Mật khẩu</span>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
            </label>
            {error && <div className="form-error">{error}</div>}
            <button className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
            </button>
          </form>
        ) : (
          <div className="form-stack">
            <p>
              Xin chào <b>{pending.user.fullName}</b>, chọn cửa hàng để quản lý:
            </p>
            <div className="store-list">
              {pending.stores.map((s) => (
                <button key={s.id} className={`store-option${s.id === lastStore ? ' last' : ''}`} onClick={() => finish(pending, s.id)}>
                  <strong>{s.name}</strong>
                  <span className="muted">
                    {ROLE_LABELS[s.role] ?? s.role}
                    {s.id === lastStore ? ' · lần trước' : ''}
                  </span>
                </button>
              ))}
            </div>
            <button className="btn btn-link" onClick={() => setPending(null)}>
              ← Đăng nhập tài khoản khác
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
