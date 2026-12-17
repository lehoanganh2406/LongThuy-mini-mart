'use client';

import Link from 'next/link';
import { CartLines } from '@/components/CartLines';
import { FreeShipBar } from '@/components/FreeShipBar';
import { SkeletonBlock } from '@/components/Skeleton';
import { CatalogGate, EmptyState } from '@/components/States';
import { useCart } from '@/lib/cart';
import { money } from '@/lib/format';
import { useTitle } from '@/lib/shop';

export function CartView() {
  useTitle('Giỏ hàng');
  return (
    <CatalogGate
      fallback={
        <div className="container section">
          <SkeletonBlock height={300} />
        </div>
      }
    >
      <Cart />
    </CatalogGate>
  );
}

function Cart() {
  const cart = useCart();
  if (!cart.ready) return null;

  if (cart.count === 0)
    return (
      <div className="container section">
        <EmptyState icon="🧺" title="Giỏ hàng đang trống">
          <p>Chọn vài món ngon cho bữa cơm nhà nhé!</p>
          <Link href="/" className="btn btn-primary">
            Bắt đầu mua sắm
          </Link>
        </EmptyState>
      </div>
    );

  return (
    <div className="container section">
      <h1 className="page-title">Giỏ hàng ({cart.count})</h1>
      <div className="two-col">
        <div className="panel">
          <CartLines />
          <button type="button" className="btn btn-link danger" onClick={() => confirm('Xoá toàn bộ giỏ hàng?') && cart.clear()}>
            Xoá toàn bộ giỏ
          </button>
        </div>
        <aside className="panel summary">
          <FreeShipBar subtotal={cart.subtotal} />
          <div className="sum-row">
            <span>Tạm tính</span>
            <strong className="price-lg">{money(cart.subtotal)}</strong>
          </div>
          <p className="note">Giá cuối cùng do cửa hàng xác nhận khi soạn đơn. Hàng cân ký tính theo khối lượng thực tế.</p>
          {cart.hasUnavailable && <p className="alert alert-warn">Giỏ có sản phẩm tạm hết hàng. Vui lòng xoá trước khi đặt hàng.</p>}
          {cart.hasUnavailable ? (
            <button type="button" className="btn btn-accent btn-lg btn-block" disabled>
              Tiến hành đặt hàng
            </button>
          ) : (
            <Link href="/thanh-toan" className="btn btn-accent btn-lg btn-block">
              Tiến hành đặt hàng
            </Link>
          )}
          <Link href="/" className="btn btn-link btn-block">
            ← Tiếp tục mua sắm
          </Link>
        </aside>
      </div>
    </div>
  );
}
