import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SkeletonPage } from '@/components/Skeleton';
import { SearchView } from './SearchView';

export const metadata: Metadata = { title: 'Tìm kiếm' };

export default function Page() {
  return (
    <Suspense fallback={<SkeletonPage />}>
      <SearchView />
    </Suspense>
  );
}
