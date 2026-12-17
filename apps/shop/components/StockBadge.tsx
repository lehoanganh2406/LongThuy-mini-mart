import type { Product } from '@/lib/types';

export function StockBadge({ product }: { product: Product }) {
  if (!product.inStock) return <span className="badge badge-out">Hết hàng</span>;
  if (product.lowStock) return <span className="badge badge-low">Sắp hết</span>;
  return <span className="badge badge-in">Còn hàng</span>;
}
