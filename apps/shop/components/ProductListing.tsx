'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { normalize } from '@/lib/format';
import type { Product } from '@/lib/types';
import { ProductGrid } from './ProductCard';
import { EmptyState } from './States';

export type SortKey = 'popular' | 'price-asc' | 'price-desc' | 'name';

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'popular', label: 'Bán chạy' },
  { key: 'price-asc', label: 'Giá tăng dần' },
  { key: 'price-desc', label: 'Giá giảm dần' },
  { key: 'name', label: 'Tên A–Z' },
];

export function sortProducts(list: Product[], sort: SortKey) {
  const arr = [...list];
  switch (sort) {
    case 'price-asc':
      return arr.sort((a, b) => a.price - b.price);
    case 'price-desc':
      return arr.sort((a, b) => b.price - a.price);
    case 'name':
      return arr.sort((a, b) => normalize(a.name).localeCompare(normalize(b.name)));
    default:
      // Còn hàng trước, rồi theo độ bán chạy
      return arr.sort((a, b) => Number(b.inStock) - Number(a.inStock) || b.popularity - a.popularity);
  }
}

/** Lưới sản phẩm có sắp xếp + lọc "chỉ còn hàng". */
export function ProductListing({ products, initialSort = 'popular', empty }: { products: Product[]; initialSort?: SortKey; empty?: ReactNode }) {
  const [sort, setSort] = useState<SortKey>(initialSort);
  const [onlyInStock, setOnlyInStock] = useState(false);

  const shown = useMemo(
    () => sortProducts(onlyInStock ? products.filter((p) => p.inStock) : products, sort),
    [products, sort, onlyInStock],
  );

  if (products.length === 0) return <>{empty}</>;

  return (
    <>
      <div className="toolbar">
        <div className="sort-tabs" role="radiogroup" aria-label="Sắp xếp">
          {SORTS.map((s) => (
            <button key={s.key} type="button" role="radio" aria-checked={sort === s.key} className={`sort-tab${sort === s.key ? ' active' : ''}`} onClick={() => setSort(s.key)}>
              {s.label}
            </button>
          ))}
        </div>
        <label className="switch">
          <input type="checkbox" checked={onlyInStock} onChange={(e) => setOnlyInStock(e.target.checked)} />
          <span className="switch-ui" aria-hidden="true" />
          Chỉ còn hàng
        </label>
      </div>
      <p className="result-count">{shown.length} sản phẩm</p>
      {shown.length ? (
        <ProductGrid products={shown} />
      ) : (
        <EmptyState icon="📦" title="Không có sản phẩm còn hàng">
          <p>Thử bỏ bộ lọc “Chỉ còn hàng”.</p>
        </EmptyState>
      )}
    </>
  );
}
