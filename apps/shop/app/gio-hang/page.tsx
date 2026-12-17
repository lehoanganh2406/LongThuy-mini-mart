import type { Metadata } from 'next';
import { CartView } from './CartView';

export const metadata: Metadata = { title: 'Giỏ hàng' };

export default function Page() {
  return <CartView />;
}
