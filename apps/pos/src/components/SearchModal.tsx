/**
 * F2 — tìm hàng theo tên / SKU / mã vạch (offline từ danh mục cache). ↑↓ chọn, Enter thêm.
 * Chưa gõ gì → duyệt theo nhóm hàng (tiện cho hàng không mã vạch: bánh mì, rau, đá…).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { browseCategory, catalogCategories, searchCatalog, type ScanHit } from '../barcode';
import { catalogStore } from '../catalog';
import { formatVnd } from '../money';
import { useStore } from '../store';
import { Modal } from './common';

export function SearchModal(props: { initial: string; onPick: (hit: ScanHit) => void; onClose: () => void }) {
  const { index } = useStore(catalogStore);
  const [q, setQ] = useState(props.initial);
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [category, setCategory] = useState<string | null>(null);
  const categories = useMemo(() => catalogCategories(index), [index]);
  const results = useMemo(
    () => (q.trim() ? searchCatalog(index, q) : category ? browseCategory(index, category) : []),
    [index, q, category],
  );

  useEffect(() => inputRef.current?.focus(), []);
  useEffect(() => setSel(0), [q, category]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  return (
    <Modal title="Tìm hàng (F2)" onClose={props.onClose} wide>
      <input
        ref={inputRef}
        className="input input-lg"
        placeholder="Gõ tên, SKU hoặc mã vạch… (không dấu cũng được)"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSel((s) => Math.min(results.length - 1, s + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSel((s) => Math.max(0, s - 1));
          } else if (e.key === 'Enter' && results[sel]) {
            e.preventDefault();
            props.onPick(results[sel]);
          }
        }}
      />
      {!q.trim() && (
        <div className="category-chips">
          {categories.map((c) => (
            <button
              key={c.name}
              type="button"
              className={`chip ${category === c.name ? 'active' : ''}`}
              onClick={() => {
                setCategory(category === c.name ? null : c.name);
                inputRef.current?.focus();
              }}
            >
              {c.name} <small>{c.count}</small>
            </button>
          ))}
        </div>
      )}
      <div className="search-results" ref={listRef}>
        {q && results.length === 0 && <p className="muted">Không tìm thấy hàng phù hợp.</p>}
        {results.map((r, i) => (
          <button
            key={`${r.item.id}-${r.barcodeId ?? 'base'}`}
            data-i={i}
            type="button"
            className={`search-row ${i === sel ? 'selected' : ''}`}
            onMouseEnter={() => setSel(i)}
            onClick={() => props.onPick(r)}
          >
            <span className="sr-name">
              {r.item.name}
              <small className="muted">
                {' '}
                · {r.item.sku}
                {r.item.soldByWeight ? ' · bán theo cân' : ''}
              </small>
            </span>
            <span className="sr-unit">{r.unitName}</span>
            <span className="sr-price">{formatVnd(r.unitPrice)}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
