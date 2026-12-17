import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SkeletonPage } from '@/components/Skeleton';
import { OrderView } from './OrderView';

export const metadata: Metadata = { title: 'Đơn hàng' };

export default function Page() {
  return (
    <Suspense fallback={<SkeletonPage />}>
      <OrderView />
    </Suspense>
  );
}
