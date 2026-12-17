'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { categoryEmoji } from '@/lib/categories';
import { useShop } from '@/lib/shop';
import { MenuIcon } from './Icons';

/** Thanh danh mục cuộn ngang (mobile) — trên desktop thay bằng menu "Danh mục". */
export function CategoryChips() {
  const { catalog } = useShop();
  const pathname = usePathname();
  const activeRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [pathname]);

  if (!catalog) return <div className="chips chips-loading" aria-hidden="true" />;
  return (
    <nav className="chips" aria-label="Danh mục sản phẩm">
      {catalog.categories.map((c) => {
        const href = `/danh-muc/${c.id}`;
        const active = pathname === href;
        return (
          <Link key={c.id} href={href} className={`chip${active ? ' active' : ''}`} ref={active ? activeRef : undefined} aria-current={active ? 'page' : undefined}>
            <span aria-hidden="true">{categoryEmoji(c.name)}</span> {c.name}
          </Link>
        );
      })}
    </nav>
  );
}

/** Nút "Danh mục" + menu thả xuống cho desktop. */
export function CategoryMenu() {
  const { catalog } = useShop();
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="catmenu" ref={ref}>
      <button type="button" className="catmenu-btn" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
        <MenuIcon width={20} height={20} /> Danh mục
      </button>
      {open && catalog && (
        <div className="catmenu-panel">
          {catalog.categories.map((c) => (
            <Link key={c.id} href={`/danh-muc/${c.id}`} className="catmenu-item">
              <span aria-hidden="true">{categoryEmoji(c.name)}</span>
              {c.name}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/** Thanh bên danh mục cho trang danh sách trên desktop. */
export function CategorySidebar({ activeId }: { activeId?: string }) {
  const { catalog } = useShop();
  if (!catalog) return null;
  const counts = new Map<string, number>();
  for (const p of catalog.items) if (p.categoryId) counts.set(p.categoryId, (counts.get(p.categoryId) ?? 0) + 1);
  return (
    <aside className="sidebar" aria-label="Danh mục">
      <h2 className="sidebar-title">Danh mục</h2>
      <ul>
        {catalog.categories.map((c) => (
          <li key={c.id}>
            <Link href={`/danh-muc/${c.id}`} className={activeId === c.id ? 'active' : ''} aria-current={activeId === c.id ? 'page' : undefined}>
              <span aria-hidden="true">{categoryEmoji(c.name)}</span>
              <span className="grow">{c.name}</span>
              <small>{counts.get(c.id) ?? 0}</small>
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}
