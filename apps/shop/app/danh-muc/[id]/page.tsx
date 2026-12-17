import type { Metadata } from 'next';
import { CategoryView } from './CategoryView';

export const metadata: Metadata = { title: 'Danh mục' };

export default function Page() {
  return <CategoryView />;
}
