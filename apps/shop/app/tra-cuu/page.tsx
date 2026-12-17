import type { Metadata } from 'next';
import { LookupView } from './LookupView';

export const metadata: Metadata = { title: 'Tra cứu đơn hàng' };

export default function Page() {
  return <LookupView />;
}
