'use client';

import { useEffect, useMemo, useState } from 'react';
import { ProductFormModal } from '@/components/products/ProductFormModal';
import { useSession } from '@/components/SessionContext';
import { Badge, Empty, ErrorState, Loading, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { formatMoney, formatQty } from '@/lib/format';
import { useApi, useDebounced } from '@/lib/useApi';
import { mediaUrl } from '@/lib/image';
import type { Category, PosCatalog, Product } from '@/lib/types';

const PAGE = 50;

export default function ProductsPage() {
  const { storeId, canManage } = useSession();
  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [needsPhoto, setNeedsPhoto] = useState(false);
  const categories = useApi(() => api<Category[]>('/categories'), []);
  const categoryName = useMemo(() => new Map(categories.data?.map((c) => [c.id, c.name]) ?? []), [categories.data]);
  const dq = useDebounced(q);
  const [items, setItems] = useState<Product[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [tick, setTick] = useState(0);
  const [editing, setEditing] = useState<string | null | undefined>(undefined); // undefined = đóng, null = tạo mới

  // Giá áp dụng tại cửa hàng (có giá riêng nếu đã đặt) — lấy từ catalog của POS
  const catalog = useApi(() => api<PosCatalog>(`/stores/${storeId}/pos/catalog`), [storeId, tick]);
  const storePrices = useMemo(() => new Map(catalog.data?.items.map((i) => [i.id, i.price]) ?? []), [catalog.data]);

  const load = async (offset: number) => {
    setLoading(true);
    setError(null);
    try {
      const rows = await api<Product[]>('/products', { query: { q: dq, categoryId, needsPhoto: needsPhoto || undefined, limit: PAGE, offset } });
      setItems((xs) => (offset === 0 ? rows : [...xs, ...rows]));
      setHasMore(rows.length === PAGE);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dq, categoryId, needsPhoto, tick]);

  return (
    <>
      <PageHeader
        title="Sản phẩm"
        subtitle="Danh mục dùng chung cho mọi cửa hàng; giá có thể đặt riêng theo cửa hàng."
        actions={
          canManage && (
            <button className="btn btn-primary" onClick={() => setEditing(null)}>
              + Thêm sản phẩm
            </button>
          )
        }
      />
      <div className="toolbar">
        <input className="search" placeholder="Tìm theo tên hoặc mã SKU…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Lọc theo nhóm hàng">
          <option value="">Tất cả nhóm hàng</option>
          {categories.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.productCount})
            </option>
          ))}
        </select>
        <label className="check">
          <input type="checkbox" checked={needsPhoto} onChange={(e) => setNeedsPhoto(e.target.checked)} /> Chưa có ảnh thật
        </label>
      </div>

      <div className="card no-pad">
        {error ? (
          <ErrorState error={error} onRetry={() => setTick((t) => t + 1)} />
        ) : items.length === 0 && loading ? (
          <Loading />
        ) : items.length === 0 ? (
          <Empty>{dq ? `Không tìm thấy sản phẩm khớp “${dq}”` : 'Chưa có sản phẩm nào'}</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table hover">
              <thead>
                <tr>
                  <th aria-label="Ảnh" />
                  <th>SKU</th>
                  <th>Tên sản phẩm</th>
                  <th>Nhóm</th>
                  <th>ĐVT</th>
                  <th className="num">Giá bán</th>
                  <th className="num">Giá tại CH</th>
                  <th className="num">VAT</th>
                  <th className="num">Tồn tối thiểu</th>
                  <th>Thuộc tính</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {items.map((p) => {
                  const sp = storePrices.get(p.id);
                  return (
                    <tr key={p.id} onClick={() => setEditing(p.id)} className="clickable">
                      <td>
                        {p.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img className="thumb" src={mediaUrl(p.imageUrl)} alt="" loading="lazy" />
                        ) : (
                          <span className="thumb thumb-empty" />
                        )}
                      </td>
                      <td className="mono">{p.sku}</td>
                      <td>
                        <strong>{p.name}</strong>
                      </td>
                      <td className="muted">{(p.categoryId && categoryName.get(p.categoryId)) || '—'}</td>
                      <td>{p.baseUnit}</td>
                      <td className="num">{formatMoney(p.salePrice)}</td>
                      <td className="num">
                        {sp !== undefined && sp !== p.salePrice ? <b className="text-blue">{formatMoney(sp)}</b> : <span className="muted">—</span>}
                      </td>
                      <td className="num">{p.vatRate === null ? 'KCT' : `${Number(p.vatRate)}%`}</td>
                      <td className="num">{formatQty(p.minStock)}</td>
                      <td className="badges">
                        {p.tracksExpiry && <Badge tone="amber">HSD{p.nearExpiryDays !== null ? ` · ${p.nearExpiryDays}n` : ''}</Badge>}
                        {p.soldByWeight && <Badge tone="blue">Cân{p.pluCode ? ` · ${p.pluCode}` : ''}</Badge>}
                        {p.leadTimeDays !== null && <Badge tone="gray">Chờ {p.leadTimeDays}n</Badge>}
                      </td>
                      <td>{p.isActive ? <Badge tone="green">Đang bán</Badge> : <Badge tone="gray">Ngừng</Badge>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {hasMore && !error && (
          <div className="load-more">
            <button className="btn" disabled={loading} onClick={() => load(items.length)}>
              {loading ? 'Đang tải…' : 'Tải thêm'}
            </button>
          </div>
        )}
      </div>

      {editing !== undefined && (
        <ProductFormModal
          productId={editing}
          storePrice={editing ? storePrices.get(editing) : undefined}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            setTick((t) => t + 1);
          }}
        />
      )}
    </>
  );
}
