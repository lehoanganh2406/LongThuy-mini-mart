'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useShop } from '@/lib/shop';
import { SkeletonPage } from './Skeleton';

export function EmptyState({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon" aria-hidden="true">
        {icon}
      </div>
      <h2>{title}</h2>
      {children}
    </div>
  );
}

/** Bọc trang cần catalog: hiện skeleton khi đang tải, thông báo lỗi + nút thử lại khi lỗi. */
export function CatalogGate({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const { loading, error, reload } = useShop();
  if (error)
    return (
      <div className="container section">
        <EmptyState icon="📡" title="Không tải được cửa hàng">
          <p>{error}</p>
          <button type="button" className="btn btn-primary" onClick={reload}>
            Thử lại
          </button>
        </EmptyState>
      </div>
    );
  if (loading) return <>{fallback ?? <SkeletonPage />}</>;
  return <>{children}</>;
}

export function NotFoundBlock({ title, text }: { title: string; text: string }) {
  return (
    <div className="container section">
      <EmptyState icon="🔎" title={title}>
        <p>{text}</p>
        <Link href="/" className="btn btn-primary">
          Về trang chủ
        </Link>
      </EmptyState>
    </div>
  );
}
