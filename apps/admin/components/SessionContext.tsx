'use client';

import { createContext, useContext } from 'react';
import type { Session } from '@/lib/session';
import type { StoreAccess } from '@/lib/types';

export interface SessionCtx {
  session: Session;
  store: StoreAccess;
  storeId: string;
  /** owner / manager: được sửa danh mục, hủy đơn, điều chỉnh kho… */
  canManage: boolean;
  /** owner / manager / stock_keeper: nhập hàng, hủy hàng */
  canReceive: boolean;
  setStore: (id: string) => void;
  logout: () => void;
}

export const SessionContext = createContext<SessionCtx | null>(null);

export function useSession(): SessionCtx {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession phải nằm trong AppShell');
  return ctx;
}
