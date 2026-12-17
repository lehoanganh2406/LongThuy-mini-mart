'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { money, matchesQuery } from '@/lib/format';
import { useShop } from '@/lib/shop';
import { SearchIcon } from './Icons';
import { ProductTile } from './ProductTile';

/** Ô tìm kiếm không dấu, có gợi ý nhanh. */
export function SearchBox() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { catalog } = useShop();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const wrapRef = useRef<HTMLFormElement>(null);

  // Giữ từ khóa khi đang ở trang tìm kiếm
  useEffect(() => {
    if (pathname === '/tim-kiem') setQ(params.get('q') ?? '');
    setOpen(false);
  }, [pathname, params]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const suggestions = useMemo(() => {
    if (!catalog || q.trim().length < 2) return [];
    return catalog.items
      .filter((p) => matchesQuery(p.name, q))
      .sort((a, b) => Number(b.inStock) - Number(a.inStock) || b.popularity - a.popularity)
      .slice(0, 6);
  }, [catalog, q]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (active >= 0 && suggestions[active]) {
      router.push(`/san-pham/${suggestions[active].id}`);
    } else if (q.trim()) {
      router.push(`/tim-kiem?q=${encodeURIComponent(q.trim())}`);
    }
    setOpen(false);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (!suggestions.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a <= 0 ? suggestions.length - 1 : a - 1));
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const showList = open && suggestions.length > 0;

  return (
    <form className="search" role="search" onSubmit={submit} ref={wrapRef}>
      <label htmlFor="search-input" className="sr-only">
        Tìm sản phẩm
      </label>
      <SearchIcon className="search-icon" width={20} height={20} />
      <input
        id="search-input"
        type="search"
        placeholder="Bạn muốn mua gì hôm nay?"
        value={q}
        autoComplete="off"
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKey}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
      />
      <button type="submit" className="search-btn">
        Tìm
      </button>
      {showList && (
        <ul className="suggest" id={listId} role="listbox">
          {suggestions.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === active}>
              <Link href={`/san-pham/${p.id}`} className={i === active ? 'active' : ''} onClick={() => setOpen(false)}>
                <ProductTile product={p} size="sm" />
                <span className="suggest-name">{p.name}</span>
                <span className="suggest-price">{p.inStock ? money(p.price) : 'Hết hàng'}</span>
              </Link>
            </li>
          ))}
          <li>
            <Link href={`/tim-kiem?q=${encodeURIComponent(q.trim())}`} className="suggest-all" onClick={() => setOpen(false)}>
              Xem tất cả kết quả cho “{q.trim()}”
            </Link>
          </li>
        </ul>
      )}
    </form>
  );
}
