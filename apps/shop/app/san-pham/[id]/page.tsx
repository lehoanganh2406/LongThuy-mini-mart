import type { Metadata } from 'next';
import { ProductView } from './ProductView';

export const metadata: Metadata = { title: 'Sản phẩm' };

export default function Page() {
  return <ProductView />;
}
