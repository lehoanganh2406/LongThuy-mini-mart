'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { useDebounced } from '@/lib/useApi';
import type { Product } from '@/lib/types';

/** Ô tìm sản phẩm (tên / SKU) có danh sách gợi ý */
export function ProductPicker({ onPick, placeholder = 'Tìm sản phẩm theo tên hoặc SKU để thêm…' }: { onPick: (p: Product) => void; placeholder?: string }) {
  const [q, setQ] = useState('');
  const dq = useDebounced(q, 250);
  const [items, setItems] = useState<Product[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!dq.trim()) {
      setItems([]);
      return;
    }
    let alive = true;
    setLoading(true);
    api<Product[]>('/products', { query: { q: dq, limit: 10 } })
      .then((rows) => {
        if (!alive) return;
        setItems(rows.filter((r) => r.isActive));
        setActive(0);
      })
      .catch(() => alive && setItems([]))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [dq]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const pick = (p: Product) => {
    onPick(p);
    setQ('');
    setItems([]);
    setOpen(false);
  };

  return (
    <div className="picker" ref={boxRef}>
      <input
        className="search"
        value={q}
        placeholder={placeholder}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, items.length - 1));
          else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0));
          else if (e.key === 'Enter') {
            e.preventDefault();
            if (items[active]) pick(items[active]);
          } else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && q.trim() && (
        <div className="picker-list">
          {loading && items.length === 0 && <div className="picker-empty">Đang tìm…</div>}
          {!loading && items.length === 0 && <div className="picker-empty">Không tìm thấy sản phẩm</div>}
          {items.map((p, i) => (
            <button type="button" key={p.id} className={`picker-item${i === active ? ' active' : ''}`} onMouseEnter={() => setActive(i)} onClick={() => pick(p)}>
              <span>
                <strong>{p.name}</strong> <span className="muted mono">{p.sku}</span>
              </span>
              <span className="muted">
                {p.baseUnit} · {formatMoney(p.salePrice)}
                {p.tracksExpiry ? ' · HSD' : ''}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
