'use client';

import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { TENANT } from './config';
import { useShop } from './shop';
import { load, save } from './storage';
import type { Pack, Product } from './types';

/** Dòng giỏ lưu trong localStorage: chỉ id + số lượng; giá/tên lấy từ catalog lúc hiển thị. */
export interface CartLine {
  productId: string;
  barcodeId: string | null; // null = đơn vị cơ sở
  quantity: number;
}

/** Dòng giỏ đã ghép với catalog. */
export interface ResolvedLine extends CartLine {
  key: string;
  product: Product | null; // null = sản phẩm không còn bán
  pack: Pack | null;
  unitName: string;
  unitPrice: number;
  lineTotal: number;
  available: boolean;
}

export const lineKey = (productId: string, barcodeId: string | null) => `${productId}:${barcodeId ?? 'base'}`;

/** Bước số lượng: hàng cân 0,5 kg; còn lại 1. */
export function qtyStep(product: Product | null, barcodeId: string | null) {
  return product?.soldByWeight && !barcodeId ? 0.5 : 1;
}

const MAX_QTY = 999;
const roundQty = (q: number) => Math.round(q * 1000) / 1000;

interface CartState {
  ready: boolean;
  lines: ResolvedLine[];
  count: number; // số dòng sản phẩm (hiển thị trên biểu tượng giỏ)
  subtotal: number;
  hasUnavailable: boolean;
  quantityOf: (productId: string, barcodeId: string | null) => number;
  add: (productId: string, barcodeId: string | null, quantity: number) => void;
  setQuantity: (productId: string, barcodeId: string | null, quantity: number) => void;
  remove: (productId: string, barcodeId: string | null) => void;
  replaceAll: (lines: CartLine[]) => void;
  clear: () => void;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
}

const CartContext = createContext<CartState | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { store, productById, catalog } = useShop();
  const storageKey = store ? `shop:${TENANT}:cart:${store.id}` : null;
  const [raw, setRaw] = useState<CartLine[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Giỏ hàng riêng cho từng cửa hàng
  useEffect(() => {
    if (!storageKey) return;
    const saved = load<CartLine[]>(storageKey, []);
    setRaw(Array.isArray(saved) ? saved.filter((l) => l && typeof l.productId === 'string' && l.quantity > 0) : []);
    setLoadedKey(storageKey);
  }, [storageKey]);

  useEffect(() => {
    if (storageKey && loadedKey === storageKey) save(storageKey, raw);
  }, [raw, storageKey, loadedKey]);

  // Đồng bộ giữa các tab
  useEffect(() => {
    if (!storageKey) return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === storageKey) setRaw(load<CartLine[]>(storageKey, []));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [storageKey]);

  const setQuantity = useCallback((productId: string, barcodeId: string | null, quantity: number) => {
    const q = Math.min(MAX_QTY, roundQty(quantity));
    setRaw((prev) => {
      const k = lineKey(productId, barcodeId);
      const exists = prev.some((l) => lineKey(l.productId, l.barcodeId) === k);
      if (q <= 0) return prev.filter((l) => lineKey(l.productId, l.barcodeId) !== k);
      if (!exists) return [...prev, { productId, barcodeId, quantity: q }];
      return prev.map((l) => (lineKey(l.productId, l.barcodeId) === k ? { ...l, quantity: q } : l));
    });
  }, []);

  const add = useCallback((productId: string, barcodeId: string | null, quantity: number) => {
    setRaw((prev) => {
      const k = lineKey(productId, barcodeId);
      const found = prev.find((l) => lineKey(l.productId, l.barcodeId) === k);
      if (!found) return [...prev, { productId, barcodeId, quantity: roundQty(Math.min(MAX_QTY, quantity)) }];
      return prev.map((l) =>
        l === found ? { ...l, quantity: roundQty(Math.min(MAX_QTY, l.quantity + quantity)) } : l,
      );
    });
  }, []);

  const remove = useCallback((productId: string, barcodeId: string | null) => setQuantity(productId, barcodeId, 0), [setQuantity]);
  const replaceAll = useCallback((lines: CartLine[]) => setRaw(lines.filter((l) => l.quantity > 0)), []);
  const clear = useCallback(() => setRaw([]), []);

  const value = useMemo<CartState>(() => {
    const lines: ResolvedLine[] = raw.map((l) => {
      const product = productById.get(l.productId) ?? null;
      const pack = l.barcodeId ? product?.packs.find((p) => p.barcodeId === l.barcodeId) ?? null : null;
      const packMissing = Boolean(l.barcodeId) && !pack;
      const unitPrice = pack ? pack.price : product?.price ?? 0;
      const available = Boolean(product) && !packMissing && (pack ? pack.inStock : product!.inStock);
      return {
        ...l,
        key: lineKey(l.productId, l.barcodeId),
        product,
        pack,
        unitName: pack?.unitName ?? product?.unit ?? '',
        unitPrice,
        lineTotal: Math.round(unitPrice * l.quantity),
        available,
      };
    });
    const byKey = new Map(raw.map((l) => [lineKey(l.productId, l.barcodeId), l.quantity]));
    return {
      ready: Boolean(catalog) && loadedKey === storageKey,
      lines,
      count: lines.length,
      subtotal: lines.filter((l) => l.available).reduce((s, l) => s + l.lineTotal, 0),
      hasUnavailable: lines.some((l) => !l.available),
      quantityOf: (productId, barcodeId) => byKey.get(lineKey(productId, barcodeId)) ?? 0,
      add,
      setQuantity,
      remove,
      replaceAll,
      clear,
      drawerOpen,
      setDrawerOpen,
    };
  }, [raw, productById, catalog, loadedKey, storageKey, add, setQuantity, remove, replaceAll, clear, drawerOpen]);

  return createElement(CartContext.Provider, { value }, children);
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart phải nằm trong CartProvider');
  return ctx;
}
