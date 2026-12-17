import { useCallback, useEffect, useState } from 'react';
import { setUnauthorizedHandler } from './api';
import { Login, StoreSelect } from './components/Login';
import { PosShell } from './components/PosShell';
import { ReceiptPrint } from './components/ReceiptPrint';
import { Toasts } from './components/StatusBar';
import { storage, type Session } from './storage';
import { toast } from './store';
import type { StoreRef } from './types';

export function App() {
  const [session, setSession] = useState<Session | null>(() => storage.getSession());
  const [store, setStore] = useState<StoreRef | null>(() => storage.getStore());

  // 401 → về đăng nhập. Chỉ xóa token; outbox, ca, danh mục trong IndexedDB giữ nguyên.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (!storage.getSession()) return;
      storage.setSession(null);
      setSession(null);
      toast('Phiên đăng nhập đã hết hạn — vui lòng đăng nhập lại. Đơn chưa đồng bộ vẫn được giữ.', 'warn', 8000);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const onLoggedIn = useCallback((s: Session) => {
    setSession(s);
    // giữ cửa hàng đã chọn nếu tài khoản mới vẫn có quyền; chỉ có 1 cửa hàng → chọn luôn
    const keep = s.stores.find((x) => x.id === storage.getStore()?.id) ?? (s.stores.length === 1 ? s.stores[0] : null);
    storage.setStore(keep);
    setStore(keep);
  }, []);

  const selectStore = useCallback((s: StoreRef) => {
    storage.setStore(s);
    setStore(s);
  }, []);

  const logout = useCallback(() => {
    storage.setSession(null);
    setSession(null);
  }, []);

  const changeStore = useCallback(() => {
    storage.setStore(null);
    setStore(null);
  }, []);

  let screen;
  if (!session) screen = <Login onLoggedIn={onLoggedIn} />;
  else if (!store) screen = <StoreSelect session={session} onSelect={selectStore} onLogout={logout} />;
  else screen = <PosShell key={store.id} session={session} store={store} onLogout={logout} onChangeStore={changeStore} />;

  return (
    <>
      <div className="app no-print">
        {screen}
        <Toasts />
      </div>
      <ReceiptPrint />
    </>
  );
}
