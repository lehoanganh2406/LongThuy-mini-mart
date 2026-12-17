'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo } from 'react';
import { CategorySidebar } from '@/components/CategoryNav';
import { ProductListing } from '@/components/ProductListing';
import { SkeletonGrid } from '@/components/Skeleton';
import { CatalogGate, EmptyState, NotFoundBlock } from '@/components/States';
import { categoryEmoji } from '@/lib/categories';
import { useShop, useTitle } from '@/lib/shop';

export function CategoryView() {
  const { id } = useParams<{ id: string }>();
  return (
    <CatalogGate
      fallback={
        <div className="container section">
          <SkeletonGrid count={8} />
        </div>
      }
    >
      <Category id={id} />
    </CatalogGate>
  );
}

function Category({ id }: { id: string }) {
  const { catalog, categoryById } = useShop();
  const cat = categoryById.get(id);
  useTitle(cat?.name ?? 'Không tìm thấy danh mục');
  const products = useMemo(() => catalog!.items.filter((p) => p.categoryId === id), [catalog, id]);

  if (!cat) return <NotFoundBlock title="Không tìm thấy danh mục" text="Danh mục này không tồn tại hoặc đã ngừng bán." />;

  return (
    <div className="container layout-side">
      <CategorySidebar activeId={id} />
      <div className="layout-main">
        <nav className="crumbs" aria-label="Đường dẫn">
          <Link href="/">Trang chủ</Link> <span aria-hidden="true">›</span> <span>{cat.name}</span>
        </nav>
        <h1 className="page-title">
          <span aria-hidden="true">{categoryEmoji(cat.name)}</span> {cat.name}
        </h1>
        <ProductListing
          key={id}
          products={products}
          empty={
            <EmptyState icon="📦" title="Danh mục chưa có sản phẩm">
              <p>Vui lòng quay lại sau hoặc xem danh mục khác.</p>
            </EmptyState>
          }
        />
      </div>
    </div>
  );
}
