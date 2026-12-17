'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { useCart } from '@/lib/cart';
import { money } from '@/lib/format';
import { CartLines } from './CartLines';
import { FreeShipBar } from './FreeShipBar';
import { CloseIcon } from './Icons';

/** Giỏ hàng trượt từ phải. */
export function MiniCart() {
  const cart = useCart();
  const { drawerOpen: open, setDrawerOpen } = cart;
  const pathname = usePathname();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setDrawerOpen(false), [pathname, setDrawerOpen]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, setDrawerOpen]);

  if (!open) return null;
  return (
    <div className="drawer-root">
      <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Giỏ hàng">
        <div className="drawer-head">
          <h2>Giỏ hàng ({cart.count})</h2>
          <button type="button" className="icon-btn" onClick={() => setDrawerOpen(false)} ref={closeRef} aria-label="Đóng giỏ hàng">
            <CloseIcon />
          </button>
        </div>
        {cart.count === 0 ? (
          <div className="drawer-empty">
            <div className="empty-icon" aria-hidden="true">
              🧺
            </div>
            <p>Giỏ hàng đang trống</p>
            <button type="button" className="btn btn-primary" onClick={() => setDrawerOpen(false)}>
              Tiếp tục mua sắm
            </button>
          </div>
        ) : (
          <>
            <div className="drawer-body">
              <FreeShipBar subtotal={cart.subtotal} />
              <CartLines compact />
            </div>
            <div className="drawer-foot">
              <div className="sum-row">
                <span>Tạm tính</span>
                <strong className="price-lg">{money(cart.subtotal)}</strong>
              </div>
              <div className="drawer-btns">
                <Link href="/gio-hang" className="btn btn-outline">
                  Xem giỏ hàng
                </Link>
                <Link href="/thanh-toan" className="btn btn-accent">
                  Đặt hàng
                </Link>
              </div>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
