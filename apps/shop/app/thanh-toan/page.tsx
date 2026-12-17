import type { Metadata } from 'next';
import { CheckoutView } from './CheckoutView';

export const metadata: Metadata = { title: 'Đặt hàng' };

export default function Page() {
  return <CheckoutView />;
}
