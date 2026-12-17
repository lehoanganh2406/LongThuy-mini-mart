'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo } from 'react';
import { CategorySidebar } from '@/components/CategoryNav';
import { ProductListing, type SortKey } from '@/components/ProductListing';
import { SkeletonGrid } from '@/components/Skeleton';
import { CatalogGate, EmptyState } from '@/components/States';
import { matchesQuery } from '@/lib/format';
import { useShop, useTitle } from '@/lib/shop';

export function SearchView() {
  return (
    <CatalogGate
      fallback={
        <div className="container section">
          <SkeletonGrid count={8} />
        </div>
      }
    >
      <Search />
    </CatalogGate>
  );
}

const SORT_KEYS: SortKey[] = ['popular', 'price-asc', 'price-desc', 'name'];

function Search() {
  const params = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const sortParam = params.get('sort') as SortKey | null;
  const initialSort = sortParam && SORT_KEYS.includes(sortParam) ? sortParam : 'popular';
  const { catalog } = useShop();
  useTitle(q ? `Tìm “${q}”` : 'Tất cả sản phẩm');

  // Không có từ khoá → hiển thị toàn bộ sản phẩm
  const results = useMemo(() => (q ? catalog!.items.filter((p) => matchesQuery(p.name, q)) : catalog!.items), [catalog, q]);

  return (
    <div className="container layout-side">
      <CategorySidebar />
      <div className="layout-main">
        <nav className="crumbs" aria-label="Đường dẫn">
          <Link href="/">Trang chủ</Link> <span aria-hidden="true">›</span> <span>{q ? 'Tìm kiếm' : 'Tất cả sản phẩm'}</span>
        </nav>
        <h1 className="page-title">{q ? <>Kết quả cho “{q}”</> : 'Tất cả sản phẩm'}</h1>
        <ProductListing
          key={`${q}|${initialSort}`}
          products={results}
          initialSort={initialSort}
          empty={
            <EmptyState icon="🔍" title={`Không tìm thấy “${q}”`}>
              <p>Thử từ khoá khác, viết không dấu cũng được (vd. “sua tuoi”, “mi goi”).</p>
              <Link href="/" className="btn btn-primary">
                Về trang chủ
              </Link>
            </EmptyState>
          }
        />
      </div>
    </div>
  );
}
