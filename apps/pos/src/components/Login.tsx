import { useState, type FormEvent } from 'react';
import { ApiError, NetworkError, request } from '../api';
import { storage, type Session } from '../storage';
import type { LoginResponse, StoreRef } from '../types';

const ROLE_LABEL: Record<string, string> = {
  owner: 'Chủ cửa hàng',
  manager: 'Quản lý',
  cashier: 'Thu ngân',
  stock_keeper: 'Thủ kho',
};

export function Login(props: { onLoggedIn: (s: Session) => void }) {
  const [tenant, setTenant] = useState(storage.getLastTenant());
  const [username, setUsername] = useState(storage.getSession()?.username ?? '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { data } = await request<LoginResponse>('/auth/login', {
        method: 'POST',
        body: { tenant: tenant.trim(), username: username.trim(), password },
        anonymous: true,
      });
      const session: Session = {
        token: data.accessToken,
        tenant: tenant.trim(),
        username: username.trim(),
        user: data.user,
        stores: data.stores,
      };
      storage.setLastTenant(session.tenant);
      storage.setSession(session);
      props.onLoggedIn(session);
    } catch (err) {
      if (err instanceof NetworkError) setError('Không kết nối được máy chủ. Cần có mạng để đăng nhập lần đầu.');
      else if (err instanceof ApiError && (err.status === 401 || err.status === 400)) setError(err.message || 'Sai thông tin đăng nhập');
      else setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center-screen">
      <form className="card login-card" onSubmit={submit}>
        <h1>POS Siêu thị mini</h1>
        <p className="muted">Đăng nhập để bắt đầu bán hàng</p>
        <label className="field">
          <span>Mã cửa hàng (tenant)</span>
          <input className="input input-lg" value={tenant} onChange={(e) => setTenant(e.target.value)} required />
        </label>
        <label className="field">
          <span>Tên đăng nhập</span>
          <input
            className="input input-lg"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoFocus
            autoComplete="username"
            required
          />
        </label>
        <label className="field">
          <span>Mật khẩu</span>
          <input
            className="input input-lg"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {error && <div className="alert alert-error">{error}</div>}
        <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
          {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </button>
        <p className="muted small">Mã quầy: {storage.getDeviceId()}</p>
      </form>
    </div>
  );
}

export function StoreSelect(props: { session: Session; onSelect: (s: StoreRef) => void; onLogout: () => void }) {
  const stores = props.session.stores;
  return (
    <div className="center-screen">
      <div className="card login-card">
        <h1>Chọn cửa hàng</h1>
        <p className="muted">Xin chào {props.session.user.fullName}</p>
        {stores.length === 0 && <div className="alert alert-error">Tài khoản chưa được gán cửa hàng nào.</div>}
        <div className="store-list">
          {stores.map((s) => (
            <button key={s.id} className="btn btn-lg btn-block store-btn" onClick={() => props.onSelect(s)}>
              <strong>{s.name}</strong>
              <span className="muted">{ROLE_LABEL[s.role] ?? s.role}</span>
            </button>
          ))}
        </div>
        <button className="btn btn-link" onClick={props.onLogout}>
          Đăng xuất
        </button>
      </div>
    </div>
  );
}
