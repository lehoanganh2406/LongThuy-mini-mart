'use client';

import Link from 'next/link';
import { OPEN_HOURS } from '@/lib/config';
import { money } from '@/lib/format';
import { useShop } from '@/lib/shop';
import { shortName } from './Header';
import { ClockIcon, PhoneIcon, PinIcon } from './Icons';

export function Footer() {
  const { info, store } = useShop();
  const name = shortName(info?.name);
  return (
    <footer className="footer">
      <div className="container footer-grid">
        <section>
          <h2 className="footer-brand">🌿 {name}</h2>
          <p className="muted-inv">Cửa hàng tiện lợi gần nhà — rau củ tươi mỗi sáng, hàng tiêu dùng đầy đủ, giá niêm yết rõ ràng.</p>
          {store && (
            <ul className="footer-contact">
              <li>
                <PinIcon width={18} height={18} /> {store.address ?? store.name}
              </li>
              {store.phone && (
                <li>
                  <PhoneIcon width={18} height={18} /> <a href={`tel:${store.phone.replace(/\s/g, '')}`}>{store.phone}</a>
                </li>
              )}
              <li>
                <ClockIcon width={18} height={18} /> Mở cửa {OPEN_HOURS} hằng ngày
              </li>
            </ul>
          )}
        </section>
        <section>
          <h3>Giao hàng</h3>
          <p className="muted-inv">
            Giao trong khu vực lân cận cửa hàng, thường trong vòng 2 giờ kể từ khi cửa hàng xác nhận. Đơn giao tận nơi tối thiểu{' '}
            {money(info?.minDeliveryTotal ?? 50000)}, miễn phí giao. Bạn cũng có thể đặt trước và đến lấy tại cửa hàng.
          </p>
        </section>
        <section>
          <h3>Đổi trả</h3>
          <p className="muted-inv">
            Kiểm tra hàng khi nhận. Sản phẩm lỗi, hư hỏng hoặc giao nhầm được đổi/hoàn tiền trong 24 giờ (hàng tươi sống: báo ngay khi nhận).
            Vui lòng giữ hoá đơn và liên hệ hotline cửa hàng.
          </p>
        </section>
        <section>
          <h3>Hỗ trợ</h3>
          <ul className="footer-links">
            <li>
              <Link href="/tra-cuu">Tra cứu đơn hàng</Link>
            </li>
            <li>
              <Link href="/gio-hang">Giỏ hàng</Link>
            </li>
            <li>
              <Link href="/">Trang chủ</Link>
            </li>
          </ul>
        </section>
      </div>
      <div className="footer-bottom">
        <div className="container">
          © {new Date().getFullYear()} {name}. Giá và tình trạng hàng có thể thay đổi; giá cuối cùng do cửa hàng xác nhận.
        </div>
      </div>
    </footer>
  );
}
