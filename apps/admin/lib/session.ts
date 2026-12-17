import type { LoginResponse, StoreAccess } from './types';

const SESSION_KEY = 'admin.session';
const STORE_KEY = 'admin.storeId';

export interface Session extends LoginResponse {
  tenant: string;
  username: string;
}

export function loadSession(): Session | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function saveSession(s: Session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(s));
}

export function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* bỏ qua */
  }
}

export function getToken(): string | null {
  return loadSession()?.accessToken ?? null;
}

export function loadStoreId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(STORE_KEY);
  } catch {
    return null;
  }
}

export function saveStoreId(id: string) {
  localStorage.setItem(STORE_KEY, id);
}

/** Cửa hàng đang chọn: lấy từ localStorage nếu còn hợp lệ, không thì cửa hàng đầu tiên. */
export function resolveStore(session: Session): StoreAccess | null {
  const saved = loadStoreId();
  return session.stores.find((s) => s.id === saved) ?? session.stores[0] ?? null;
}
