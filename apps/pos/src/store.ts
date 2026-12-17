/** Store nhỏ kiểu "external store" cho React (useSyncExternalStore) — trạng thái đồng bộ & thông báo. */
import { useSyncExternalStore } from 'react';

export function createStore<T extends object>(initial: T) {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(patch: Partial<T>) {
      state = { ...state, ...patch };
      listeners.forEach((l) => l());
    },
    subscribe(l: () => void) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
  };
}

export type Store<T extends object> = ReturnType<typeof createStore<T>>;

export function useStore<T extends object>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

// ---------- Trạng thái đồng bộ (thanh trạng thái)
export interface SyncState {
  online: boolean; // navigator.onLine
  reachable: boolean; // lần gọi API gần nhất có tới được server
  pending: number; // đơn chờ đồng bộ
  errors: number; // đơn lỗi (4xx) cần xử lý
  syncing: boolean;
  catalogSyncedAt: string | null;
  catalogCount: number;
  /** Tăng mỗi khi outbox đổi → các màn hình danh sách tự tải lại */
  outboxRev: number;
  shiftRev: number;
}

export const syncStore = createStore<SyncState>({
  online: typeof navigator !== 'undefined' ? navigator.onLine : true,
  reachable: true,
  pending: 0,
  errors: 0,
  syncing: false,
  catalogSyncedAt: null,
  catalogCount: 0,
  outboxRev: 0,
  shiftRev: 0,
});

// ---------- Thông báo (toast)
export interface Toast {
  id: number;
  kind: 'info' | 'success' | 'warn' | 'error';
  text: string;
}

export const toastStore = createStore<{ toasts: Toast[] }>({ toasts: [] });
let toastId = 0;

export function toast(text: string, kind: Toast['kind'] = 'info', ms = 4500) {
  const id = ++toastId;
  toastStore.set({ toasts: [...toastStore.get().toasts, { id, kind, text }].slice(-5) });
  setTimeout(() => dismissToast(id), ms);
}

export function dismissToast(id: number) {
  toastStore.set({ toasts: toastStore.get().toasts.filter((t) => t.id !== id) });
}
