'use client';

import { money } from '@/lib/format';
import { useShop } from '@/lib/shop';

/** Thanh tiến độ tới mức giao hàng miễn phí / tối thiểu. */
export function FreeShipBar({ subtotal }: { subtotal: number }) {
  const { info } = useShop();
  if (!info) return null;
  const min = info.minDeliveryTotal;
  const pct = Math.min(100, Math.round((subtotal / min) * 100));
  const left = min - subtotal;
  return (
    <div className="freeship">
      <p>
        {left > 0 ? (
          <>
            Mua thêm <strong>{money(left)}</strong> để được <strong>giao tận nơi miễn phí</strong>
          </>
        ) : (
          <>🎉 Đơn của bạn đủ điều kiện <strong>giao tận nơi miễn phí</strong></>
        )}
      </p>
      <div className="freeship-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Tiến độ giao miễn phí">
        <div className="freeship-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
