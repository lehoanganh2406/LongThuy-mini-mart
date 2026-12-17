import { categoryStyle } from '@/lib/categories';
import { isIllustration, mediaUrl } from '@/lib/config';
import type { Product } from '@/lib/types';

/** Tách tên thành nhãn ngắn + quy cách (vd. "Bia Heineken lon 330ml" → "Bia Heineken lon", "330ml"). */
function splitName(name: string) {
  const words = name.split(/\s+/);
  const idx = words.findIndex((w) => /\d/.test(w));
  const head = (idx > 0 ? words.slice(0, idx) : words).slice(0, 4).join(' ');
  const size = words.find((w) => /^\d+([.,]\d+)?(ml|l|g|kg|gr|gói|viên|cái|m)?$/i.test(w)) ?? '';
  return { head, size };
}

/** Ảnh sản phẩm: dùng imageUrl nếu có, nếu không vẽ ô màu theo danh mục + emoji + nhãn. */
export function ProductTile({ product, size = 'md' }: { product: Product; size?: 'sm' | 'md' | 'lg' }) {
  if (product.imageUrl) {
    return (
      <div className={`tile tile-${size} tile-img`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={mediaUrl(product.imageUrl)} alt={product.name} loading="lazy" />
        {size !== 'sm' && isIllustration(product.imageUrl) && <span className="tile-note">Ảnh minh họa</span>}
      </div>
    );
  }
  const st = categoryStyle(product.category);
  const { head, size: qty } = splitName(product.name);
  return (
    <div
      className={`tile tile-${size}`}
      style={{ background: `linear-gradient(140deg, ${st.bg[0]} 0%, ${st.bg[1]} 100%)` }}
      role="img"
      aria-label={product.name}
    >
      <span className="tile-emoji" aria-hidden="true">
        {st.emoji}
      </span>
      {size !== 'sm' && (
        <span className="tile-label" aria-hidden="true">
          {head}
          {qty && <em>{qty}</em>}
        </span>
      )}
    </div>
  );
}
