'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { shortName } from '@/components/Header';
import { ChevronRight, StoreIcon, TruckIcon, ClockIcon } from '@/components/Icons';
import { ProductRow } from '@/components/ProductCard';
import { SkeletonBlock, SkeletonGrid } from '@/components/Skeleton';
import { CatalogGate } from '@/components/States';
import { categoryStyle } from '@/lib/categories';
import { OPEN_HOURS } from '@/lib/config';
import { money } from '@/lib/format';
import { useShop, useTitle } from '@/lib/shop';
import type { Product } from '@/lib/types';

/** Còn hàng lên trước, rồi bán chạy. */
const byPopularity = (a: Product, b: Product) => Number(b.inStock) - Number(a.inStock) || b.popularity - a.popularity;

export function HomeView() {
  useTitle(null);
  return (
    <CatalogGate
      fallback={
        <div className="container section">
          <SkeletonBlock height={200} />
          <div style={{ height: 24 }} />
          <SkeletonGrid count={6} />
        </div>
      }
    >
      <Home />
    </CatalogGate>
  );
}

function Home() {
  const { info, store, catalog } = useShop();
  const items = catalog!.items;

  const best = useMemo(() => [...items].filter((p) => p.inStock).sort(byPopularity).slice(0, 12), [items]);
  const sections = useMemo(
    () =>
      catalog!.categories
        .map((c) => ({ cat: c, products: items.filter((p) => p.categoryId === c.id).sort(byPopularity) }))
        .filter((s) => s.products.length > 0)
        // Danh mục bán chạy lên trước
        .sort((a, b) => b.products.reduce((s, p) => s + p.popularity, 0) - a.products.reduce((s, p) => s + p.popularity, 0)),
    [catalog, items],
  );

  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <div className="hero-text">
            <p className="hero-kicker">{shortName(info?.name)}</p>
            <h1>
              Đi chợ online —<br />
              <span>giao nhanh trong 2 giờ</span>
            </h1>
            <p className="hero-sub">Rau củ tươi mỗi sáng, thịt cá, đồ uống và hàng gia dụng — giá như mua tại quầy.</p>
            <div className="hero-cta">
              <a href="#ban-chay" className="btn btn-accent btn-lg">
                Mua ngay
              </a>
              <Link href="/tra-cuu" className="btn btn-ghost-inv btn-lg">
                Tra cứu đơn
              </Link>
            </div>
          </div>
          <ul className="hero-perks">
            <li>
              <TruckIcon />
              <div>
                <strong>Giao tận nơi miễn phí</strong>
                <span>cho đơn từ {money(info!.minDeliveryTotal)}</span>
              </div>
            </li>
            <li>
              <StoreIcon />
              <div>
                <strong>Đặt trước, lấy tại cửa hàng</strong>
                <span>{store?.address ?? store?.name}</span>
              </div>
            </li>
            <li>
              <ClockIcon />
              <div>
                <strong>Mở cửa {OPEN_HOURS}</strong>
                <span>Thanh toán khi nhận hoặc chuyển khoản</span>
              </div>
            </li>
          </ul>
        </div>
      </section>

      <div className="container">
        <section className="section" aria-labelledby="cat-h">
          <h2 id="cat-h" className="section-title">
            Danh mục
          </h2>
          <div className="catgrid">
            {catalog!.categories.map((c) => {
              const st = categoryStyle(c.name);
              return (
                <Link key={c.id} href={`/danh-muc/${c.id}`} className="catcell">
                  <span className="catcell-icon" style={{ background: `linear-gradient(140deg, ${st.bg[0]}, ${st.bg[1]})` }} aria-hidden="true">
                    {st.emoji}
                  </span>
                  <span className="catcell-name">{c.name}</span>
                </Link>
              );
            })}
          </div>
        </section>

        {best.length > 0 && (
          <section className="section section-hot" id="ban-chay" aria-labelledby="best-h">
            <div className="section-head">
              <h2 id="best-h" className="section-title">
                🔥 Bán chạy
              </h2>
              <Link href="/tim-kiem?sort=popular" className="see-all">
                Xem thêm <ChevronRight width={16} height={16} />
              </Link>
            </div>
            <ProductRow products={best} />
          </section>
        )}

        {sections.map(({ cat, products }) => (
          <section key={cat.id} className="section" aria-labelledby={`h-${cat.id}`}>
            <div className="section-head">
              <h2 id={`h-${cat.id}`} className="section-title">
                <span aria-hidden="true">{categoryStyle(cat.name).emoji}</span> {cat.name}
              </h2>
              <Link href={`/danh-muc/${cat.id}`} className="see-all">
                Xem tất cả ({products.length}) <ChevronRight width={16} height={16} />
              </Link>
            </div>
            <ProductRow products={products.slice(0, 8)} />
          </section>
        ))}
      </div>
    </>
  );
}
