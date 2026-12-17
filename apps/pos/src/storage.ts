/** Phiên đăng nhập & cài đặt máy — localStorage (nhỏ, đồng bộ). Dữ liệu lớn nằm ở IndexedDB (db.ts). */
import type { StoreRef } from './types';

export interface Session {
  token: string;
  tenant: string;
  username: string;
  user: { id: string; fullName: string };
  stores: StoreRef[];
}

export type PaperWidth = 80 | 58;

const K = {
  session: 'pos.session',
  store: 'pos.store',
  deviceId: 'pos.deviceId',
  paper: 'pos.paper',
  lastTenant: 'pos.lastTenant',
};

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  if (value === null || value === undefined) localStorage.removeItem(key);
  else localStorage.setItem(key, JSON.stringify(value));
}

export const storage = {
  getSession: () => read<Session>(K.session),
  setSession: (s: Session | null) => write(K.session, s),
  getStore: () => read<StoreRef>(K.store),
  setStore: (s: StoreRef | null) => write(K.store, s),
  getLastTenant: () => read<string>(K.lastTenant) ?? 'demo',
  setLastTenant: (t: string) => write(K.lastTenant, t),

  /** Mã quầy theo trình duyệt — mặc định "Q1", sửa trong Cài đặt. */
  getDeviceId(): string {
    let id = read<string>(K.deviceId);
    if (!id) {
      id = 'Q1';
      write(K.deviceId, id);
    }
    return id;
  },
  setDeviceId: (id: string) => write(K.deviceId, id),

  getPaper: (): PaperWidth => (read<number>(K.paper) === 58 ? 58 : 80),
  setPaper: (p: PaperWidth) => write(K.paper, p),
};
