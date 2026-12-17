'use client';

import Link from 'next/link';
import { Suspense } from 'react';
import { useCart } from '@/lib/cart';
import { money } from '@/lib/format';
import { useShop } from '@/lib/shop';
import { CategoryChips, CategoryMenu } from './CategoryNav';
import { CartIcon, ReceiptIcon } from './Icons';
import { SearchBox } from './SearchBox';

/** Tên cửa hàng hiển thị (bỏ phần chú thích trong ngoặc, vd. "(dữ liệu mẫu)"). */
export function shortName(name: string | undefined) {
  return (name ?? '').replace(/\s*\(.*?\)\s*/g, ' ').trim() || 'Mini Mart';
}

export function Header() {
  const { info, store, selectStore } = useShop();
  const cart = useCart();

  return (
    <header className="header">
      <div className="topbar">
        <div className="container topbar-inner">
          <span>🚚 Giao nhanh trong 2 giờ{info ? ` · Giao miễn phí đơn từ ${money(info.minDeliveryTotal)}` : ''}</span>
          {info && info.stores.length > 1 ? (
            <label className="store-pick">
              <span className="sr-only">Chọn cửa hàng</span>
              📍
              <select value={store?.id ?? ''} onChange={(e) => selectStore(e.target.value)}>
                {info.stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            store && <span className="hide-sm">📍 {store.name}</span>
          )}
        </div>
      </div>
      <div className="container header-main">
        <Link href="/" className="logo" aria-label={`${shortName(info?.name)} — Trang chủ`}>
          <span className="logo-mark" aria-hidden="true">
            🌿
          </span>
          <span className="logo-text">
            {info ? shortName(info.name) : <span className="sk sk-inline" />}
            <small>Đi chợ online</small>
          </span>
        </Link>
        <div className="header-cat">
          <CategoryMenu />
        </div>
        <div className="header-search">
          <Suspense fallback={<div className="search" />}>
            <SearchBox />
          </Suspense>
        </div>
        <nav className="header-actions" aria-label="Tài khoản và giỏ hàng">
          <Link href="/tra-cuu" className="hdr-btn">
            <ReceiptIcon />
            <span className="hdr-label">Tra cứu đơn</span>
          </Link>
          <button type="button" className="hdr-btn hdr-cart" onClick={() => cart.setDrawerOpen(true)} aria-label={`Giỏ hàng, ${cart.count} sản phẩm`}>
            <span className="cart-icon-wrap">
              <CartIcon />
              {cart.count > 0 && <span className="cart-badge">{cart.count > 99 ? '99+' : cart.count}</span>}
            </span>
            <span className="hdr-label">Giỏ hàng</span>
          </button>
        </nav>
      </div>
      <div className="header-chips">
        <CategoryChips />
      </div>
    </header>
  );
}
