'use client';

import Link from 'next/link';
import { qtyStep, useCart } from '@/lib/cart';
import { money } from '@/lib/format';
import { useToast } from '@/lib/toast';
import type { Product } from '@/lib/types';
import { ProductTile } from './ProductTile';
import { QtyStepper } from './QtyStepper';
import { StockBadge } from './StockBadge';

export function ProductCard({ product }: { product: Product }) {
  const cart = useCart();
  const toast = useToast();
  const step = qtyStep(product, null);
  const inCart = cart.quantityOf(product.id, null);
  const href = `/san-pham/${product.id}`;
  const bestPack = product.packs[product.packs.length - 1];

  const add = () => {
    cart.add(product.id, null, step);
    toast({ kind: 'success', message: `Đã thêm ${product.name}`, action: { label: 'Xem giỏ', href: '/gio-hang' } });
  };

  return (
    <article className={`card${product.inStock ? '' : ' card-out'}`}>
      <Link href={href} className="card-media" tabIndex={-1} aria-hidden="true">
        <ProductTile product={product} />
        {product.lowStock && product.inStock && <span className="card-flag">Sắp hết</span>}
      </Link>
      <div className="card-body">
        <h3 className="card-title">
          <Link href={href}>{product.name}</Link>
        </h3>
        <div className="card-price">
          <strong>{money(product.price)}</strong>
          <span>/{product.unit}</span>
        </div>
        <div className="card-meta">
          {bestPack ? <span className="card-pack">Có {bestPack.unitName}</span> : <span />}
          {!product.inStock && <StockBadge product={product} />}
        </div>
      </div>
      <div className="card-action">
        {!product.inStock ? (
          <button type="button" className="btn btn-block btn-disabled" disabled>
            Hết hàng
          </button>
        ) : inCart > 0 ? (
          <QtyStepper
            size="sm"
            value={inCart}
            step={step}
            unit={product.soldByWeight ? product.unit : undefined}
            label={product.name}
            onChange={(v) => cart.setQuantity(product.id, null, v)}
          />
        ) : (
          <button type="button" className="btn btn-primary btn-block" onClick={add} aria-label={`Thêm ${product.name} vào giỏ`}>
            Thêm vào giỏ
          </button>
        )}
      </div>
    </article>
  );
}

export function ProductGrid({ products }: { products: Product[] }) {
  return (
    <div className="grid">
      {products.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </div>
  );
}

export function ProductRow({ products }: { products: Product[] }) {
  return (
    <div className="row-scroll">
      {products.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </div>
  );
}
