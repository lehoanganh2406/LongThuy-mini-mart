'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError } from './api';
import { TENANT } from './config';
import { load, save } from './storage';
import type { Catalog, Category, Product, ShopInfo, StoreInfo } from './types';

interface ShopState {
  info: ShopInfo | null;
  store: StoreInfo | null;
  catalog: Catalog | null;
  /** Tra cứu nhanh theo id */
  productById: Map<string, Product>;
  categoryById: Map<string, Category>;
  loading: boolean;
  error: string | null;
  selectStore: (id: string) => void;
  reload: () => void;
}

const ShopContext = createContext<ShopState | null>(null);
const STORE_KEY = `shop:${TENANT}:store`;

/** Tải thông tin cửa hàng + danh mục một lần, chia sẻ cho mọi trang. */
export function ShopProvider({ children }: { children: ReactNode }) {
  const [info, setInfo] = useState<ShopInfo | null>(null);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  // 1) Thông tin cửa hàng
  useEffect(() => {
    let alive = true;
    setError(null);
    api
      .shopInfo()
      .then((i) => {
        if (!alive) return;
        setInfo(i);
        const saved = load<string | null>(STORE_KEY, null);
        setStoreId(i.stores.find((s) => s.id === saved)?.id ?? i.stores[0]?.id ?? null);
      })
      .catch((e: unknown) => alive && setError(e instanceof ApiError ? e.message : 'Không tải được cửa hàng'));
    return () => {
      alive = false;
    };
  }, [nonce]);

  // 2) Danh mục sản phẩm của cửa hàng đã chọn
  useEffect(() => {
    if (!storeId) return;
    let alive = true;
    setCatalog(null);
    api
      .catalog(storeId)
      .then((c) => alive && setCatalog(c))
      .catch((e: unknown) => alive && setError(e instanceof ApiError ? e.message : 'Không tải được danh mục sản phẩm'));
    return () => {
      alive = false;
    };
  }, [storeId, nonce]);

  const selectStore = useCallback((id: string) => {
    save(STORE_KEY, id);
    setStoreId(id);
  }, []);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  const value = useMemo<ShopState>(() => {
    const store = info?.stores.find((s) => s.id === storeId) ?? null;
    return {
      info,
      store,
      catalog,
      productById: new Map((catalog?.items ?? []).map((p) => [p.id, p])),
      categoryById: new Map((catalog?.categories ?? []).map((c) => [c.id, c])),
      loading: !error && (!info || !catalog),
      error,
      selectStore,
      reload,
    };
  }, [info, storeId, catalog, error, selectStore, reload]);

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop() {
  const ctx = useContext(ShopContext);
  if (!ctx) throw new Error('useShop phải nằm trong ShopProvider');
  return ctx;
}

/** Đặt tiêu đề tab theo trang (các trang là client component). */
export function useTitle(title: string | null | undefined) {
  const { info } = useShop();
  useEffect(() => {
    const shop = info?.name ?? 'Đi chợ online';
    document.title = title ? `${title} | ${shop}` : shop;
  }, [title, info?.name]);
}
