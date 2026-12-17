'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ChevronRight, StoreIcon, TruckIcon } from '@/components/Icons';
import { ProductRow } from '@/components/ProductCard';
import { ProductTile } from '@/components/ProductTile';
import { QtyStepper } from '@/components/QtyStepper';
import { SkeletonBlock } from '@/components/Skeleton';
import { CatalogGate, NotFoundBlock } from '@/components/States';
import { StockBadge } from '@/components/StockBadge';
import { qtyStep, useCart } from '@/lib/cart';
import { money, num } from '@/lib/format';
import { useShop, useTitle } from '@/lib/shop';
import { useToast } from '@/lib/toast';
import type { Product } from '@/lib/types';

export function ProductView() {
  const { id } = useParams<{ id: string }>();
  return (
    <CatalogGate
      fallback={
        <div className="container section pd">
          <SkeletonBlock height={320} />
          <div>
            <SkeletonBlock height={40} />
            <div style={{ height: 16 }} />
            <SkeletonBlock height={200} />
          </div>
        </div>
      }
    >
      <Detail key={id} id={id} />
    </CatalogGate>
  );
}

function Detail({ id }: { id: string }) {
  const { productById, catalog, info } = useShop();
  const product = productById.get(id);
  useTitle(product?.name ?? 'Không tìm thấy sản phẩm');

  const related = useMemo(() => {
    if (!product) return [];
    return catalog!.items
      .filter((p) => p.categoryId === product.categoryId && p.id !== product.id)
      .sort((a, b) => Number(b.inStock) - Number(a.inStock) || b.popularity - a.popularity)
      .slice(0, 10);
  }, [catalog, product]);

  if (!product) return <NotFoundBlock title="Không tìm thấy sản phẩm" text="Sản phẩm này không tồn tại hoặc đã ngừng bán." />;

  return (
    <div className="container section">
      <nav className="crumbs" aria-label="Đường dẫn">
        <Link href="/">Trang chủ</Link> <span aria-hidden="true">›</span>{' '}
        {product.categoryId ? <Link href={`/danh-muc/${product.categoryId}`}>{product.category}</Link> : <span>Khác</span>}{' '}
        <span aria-hidden="true">›</span> <span>{product.name}</span>
      </nav>
      <div className="pd">
        <div className="pd-media">
          <ProductTile product={product} size="lg" />
        </div>
        <div className="pd-info">
          <h1 className="pd-name">{product.name}</h1>
          <div className="pd-meta">
            <StockBadge product={product} />
            <span className="muted">Mã: {product.sku}</span>
          </div>
          <Buy product={product} />
          <ul className="pd-perks">
            <li>
              <TruckIcon width={20} height={20} /> Giao tận nơi miễn phí cho đơn từ {money(info!.minDeliveryTotal)}
            </li>
            <li>
              <StoreIcon width={20} height={20} /> Hoặc đặt trước, đến lấy tại cửa hàng
            </li>
          </ul>
          <p className="note">Giá hiển thị là giá bán tại cửa hàng; giá cuối cùng do cửa hàng xác nhận khi soạn đơn.</p>
        </div>
      </div>

      {related.length > 0 && (
        <section className="section" aria-labelledby="rel-h">
          <div className="section-head">
            <h2 id="rel-h" className="section-title">
              Sản phẩm cùng loại
            </h2>
            {product.categoryId && (
              <Link href={`/danh-muc/${product.categoryId}`} className="see-all">
                Xem tất cả <ChevronRight width={16} height={16} />
              </Link>
            )}
          </div>
          <ProductRow products={related} />
        </section>
      )}
    </div>
  );
}

/** Chọn quy cách (lẻ / lốc / thùng) + số lượng + thêm vào giỏ. */
function Buy({ product }: { product: Product }) {
  const cart = useCart();
  const toast = useToast();
  const [barcodeId, setBarcodeId] = useState<string | null>(null);
  const step = qtyStep(product, barcodeId);
  const [qty, setQty] = useState(step);

  const pack = barcodeId ? product.packs.find((p) => p.barcodeId === barcodeId) ?? null : null;
  const price = pack ? pack.price : product.price;
  const unitName = pack ? pack.unitName : product.unit;
  const canBuy = pack ? pack.inStock : product.inStock;
  const inCart = cart.quantityOf(product.id, barcodeId);

  const choose = (id: string | null) => {
    setBarcodeId(id);
    setQty(qtyStep(product, id));
  };

  const add = () => {
    cart.add(product.id, barcodeId, qty);
    toast({
      kind: 'success',
      message: `Đã thêm ${num(qty)} ${unitName} ${product.name}`,
      action: { label: 'Xem giỏ', href: '/gio-hang' },
    });
  };

  return (
    <div className="buy">
      <div className="pd-price">
        <strong>{money(price)}</strong>
        <span>/{unitName}</span>
      </div>
      {product.soldByWeight && !pack && <p className="muted small">Hàng cân ký — đặt theo bước 0,5 kg, cửa hàng cân thực tế khi soạn hàng.</p>}

      {product.packs.length > 0 && (
        <fieldset className="packs">
          <legend>Chọn quy cách</legend>
          <label className={`pack${barcodeId === null ? ' active' : ''}${product.inStock ? '' : ' disabled'}`}>
            <input type="radio" name="pack" checked={barcodeId === null} onChange={() => choose(null)} />
            <span className="pack-name">Mua lẻ ({product.unit})</span>
            <span className="pack-price">{money(product.price)}</span>
          </label>
          {product.packs.map((p) => {
            const perUnit = p.price / p.unitFactor;
            const saving = product.price * p.unitFactor - p.price;
            const pct = Math.round((saving / (product.price * p.unitFactor)) * 100);
            return (
              <label key={p.barcodeId} className={`pack${barcodeId === p.barcodeId ? ' active' : ''}${p.inStock ? '' : ' disabled'}`}>
                <input type="radio" name="pack" checked={barcodeId === p.barcodeId} onChange={() => choose(p.barcodeId)} />
                <span className="pack-name">
                  {p.unitName}
                  <small>
                    {num(p.unitFactor)} {product.unit} · {money(perUnit)}/{product.unit}
                  </small>
                </span>
                <span className="pack-price">
                  {money(p.price)}
                  {saving > 0 && pct >= 1 && <small className="save">Tiết kiệm {money(saving)} (−{pct}%)</small>}
                  {!p.inStock && <small className="out">Không đủ hàng</small>}
                </span>
              </label>
            );
          })}
        </fieldset>
      )}

      {canBuy ? (
        <div className="buy-row">
          <QtyStepper
            value={qty}
            step={step}
            min={step}
            unit={product.soldByWeight && !pack ? 'kg' : undefined}
            label={product.name}
            onChange={setQty}
          />
          <button type="button" className="btn btn-accent btn-lg grow" onClick={add}>
            Thêm vào giỏ · {money(Math.round(price * qty))}
          </button>
        </div>
      ) : (
        <button type="button" className="btn btn-lg btn-block btn-disabled" disabled>
          {product.inStock ? 'Quy cách này không đủ hàng' : 'Tạm hết hàng'}
        </button>
      )}
      {inCart > 0 && (
        <p className="in-cart">
          ✓ Đã có {num(inCart)} {unitName} trong giỏ ·{' '}
          <Link href="/gio-hang">Xem giỏ hàng</Link>
        </p>
      )}
    </div>
  );
}
