'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ROLE_LABELS } from '@/lib/format';
import { api } from '@/lib/api';
import { clearSession, loadSession, resolveStore, saveStoreId, type Session } from '@/lib/session';
import { SessionContext, type SessionCtx } from './SessionContext';
import { Loading } from './ui';

const NAV = [
  { href: '/', label: 'Tổng quan', icon: '◧' },
  { href: '/products', label: 'Sản phẩm', icon: '▤' },
  { href: '/purchases', label: 'Nhập hàng', icon: '⇩' },
  { href: '/stock', label: 'Tồn kho', icon: '▦' },
  { href: '/suggestions', label: 'Gợi ý nhập / xả', icon: '✦' },
  { href: '/orders', label: 'Đơn hàng', icon: '≡' },
  { href: '/online-orders', label: 'Đơn online', icon: '🛒' },
  { href: '/invoices', label: 'Hóa đơn điện tử', icon: '⎙' },
  { href: '/reports', label: 'Báo cáo', icon: '▥' },
];

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [session, setSession] = useState<Session | null>(null);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    const s = loadSession();
    if (!s) {
      router.replace('/login');
      return;
    }
    const store = resolveStore(s);
    if (!store) {
      router.replace('/login');
      return;
    }
    setSession(s);
    setStoreId(store.id);
  }, [router]);

  useEffect(() => setNavOpen(false), [pathname]);

  // Số đơn online mới — hiện trên menu, làm mới mỗi 30 giây
  const [newOnline, setNewOnline] = useState(0);
  useEffect(() => {
    if (!storeId) return;
    const load = () =>
      api<{ new?: number }>(`/stores/${storeId}/online-orders/counts`)
        .then((c) => setNewOnline(c.new ?? 0))
        .catch(() => undefined);
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [storeId, pathname]);

  const logout = useCallback(() => {
    clearSession();
    router.replace('/login');
  }, [router]);

  const setStore = useCallback((id: string) => {
    saveStoreId(id);
    setStoreId(id);
  }, []);

  const ctx = useMemo<SessionCtx | null>(() => {
    if (!session || !storeId) return null;
    const store = session.stores.find((s) => s.id === storeId);
    if (!store) return null;
    return {
      session,
      store,
      storeId,
      canManage: store.role === 'owner' || store.role === 'manager',
      canReceive: store.role !== 'cashier',
      setStore,
      logout,
    };
  }, [session, storeId, setStore, logout]);

  if (!ctx) return <Loading text="Đang kiểm tra đăng nhập…" />;

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  return (
    <SessionContext.Provider value={ctx}>
      <div className={`shell${navOpen ? ' nav-open' : ''}`}>
        <aside className="sidebar">
          <div className="brand">
            <span className="brand-logo">LT</span>
            <div>
              <div className="brand-name">LongThuy Mart</div>
              <div className="brand-sub">Trang quản lý</div>
            </div>
          </div>
          <nav>
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={`nav-link${isActive(n.href) ? ' active' : ''}`}>
                <span className="nav-icon" aria-hidden>
                  {n.icon}
                </span>
                {n.label}
                {n.href === '/online-orders' && newOnline > 0 && <span className="nav-badge">{newOnline}</span>}
              </Link>
            ))}
          </nav>
        </aside>
        <div className="nav-scrim" onClick={() => setNavOpen(false)} />
        <div className="main">
          <header className="topbar">
            <button className="icon-btn nav-toggle" onClick={() => setNavOpen((v) => !v)} aria-label="Menu">
              ☰
            </button>
            <div className="store-switch">
              <span className="muted">Cửa hàng</span>
              {ctx.session.stores.length > 1 ? (
                <select value={ctx.storeId} onChange={(e) => setStore(e.target.value)}>
                  {ctx.session.stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              ) : (
                <strong>{ctx.store.name}</strong>
              )}
            </div>
            <div className="topbar-right">
              <div className="user">
                <div className="user-name">{ctx.session.user.fullName}</div>
                <div className="user-role">
                  {ROLE_LABELS[ctx.store.role] ?? ctx.store.role} · {ctx.session.tenant}
                </div>
              </div>
              <button className="btn btn-sm" onClick={logout}>
                Đăng xuất
              </button>
            </div>
          </header>
          {ctx.store.role === 'cashier' && (
            <div className="role-warning">
              Bạn đang đăng nhập với vai trò <b>thu ngân</b> tại cửa hàng này — phần lớn mục quản lý sẽ bị từ chối truy cập.
            </div>
          )}
          {/* key = storeId: đổi cửa hàng thì làm mới toàn bộ trang */}
          <main className="content" key={ctx.storeId}>
            {children}
          </main>
        </div>
      </div>
    </SessionContext.Provider>
  );
}
