'use client';

import Link from 'next/link';
import { qtyStep, useCart, type ResolvedLine } from '@/lib/cart';
import { money, num } from '@/lib/format';
import { TrashIcon } from './Icons';
import { ProductTile } from './ProductTile';
import { QtyStepper } from './QtyStepper';

function Line({ line, compact }: { line: ResolvedLine; compact?: boolean }) {
  const cart = useCart();
  const p = line.product;
  const step = qtyStep(p, line.barcodeId);
  const label = p ? `${p.name}${line.pack ? ` (${line.pack.unitName})` : ''}` : 'Sản phẩm';
  return (
    <li className={`cline${line.available ? '' : ' cline-bad'}`}>
      <div className="cline-media">{p ? <ProductTile product={p} size="sm" /> : <div className="tile tile-sm">❔</div>}</div>
      <div className="cline-info">
        {p ? (
          <Link href={`/san-pham/${p.id}`} className="cline-name">
            {p.name}
          </Link>
        ) : (
          <span className="cline-name">Sản phẩm không còn bán</span>
        )}
        <div className="cline-sub">
          {line.pack ? (
            <span className="tag">{line.pack.unitName}</span>
          ) : (
            p && <span className="muted">{money(line.unitPrice)}/{line.unitName}</span>
          )}
          {line.pack && <span className="muted">{money(line.unitPrice)}/{line.unitName}</span>}
        </div>
        {!line.available && <p className="cline-warn">{p ? 'Tạm hết hàng — vui lòng xoá khỏi giỏ' : 'Vui lòng xoá khỏi giỏ'}</p>}
        <div className="cline-bottom">
          {line.available ? (
            <QtyStepper
              size="sm"
              value={line.quantity}
              step={step}
              min={step}
              unit={p?.soldByWeight && !line.pack ? 'kg' : undefined}
              label={label}
              onChange={(v) => cart.setQuantity(line.productId, line.barcodeId, v)}
            />
          ) : (
            <span className="muted">SL: {num(line.quantity)}</span>
          )}
          {!compact && <strong className="cline-total">{money(line.lineTotal)}</strong>}
          <button type="button" className="icon-btn" onClick={() => cart.remove(line.productId, line.barcodeId)} aria-label={`Xoá ${label} khỏi giỏ`}>
            <TrashIcon width={18} height={18} />
          </button>
        </div>
        {compact && <strong className="cline-total-c">{money(line.lineTotal)}</strong>}
      </div>
    </li>
  );
}

export function CartLines({ compact }: { compact?: boolean }) {
  const { lines } = useCart();
  return (
    <ul className="clines">
      {lines.map((l) => (
        <Line key={l.key} line={l} compact={compact} />
      ))}
    </ul>
  );
}
