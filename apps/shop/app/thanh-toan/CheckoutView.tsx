'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PhoneIcon, PinIcon, StoreIcon, TruckIcon } from '@/components/Icons';
import { SkeletonBlock } from '@/components/Skeleton';
import { CatalogGate, EmptyState } from '@/components/States';
import { api, ApiError } from '@/lib/api';
import { qtyStep, useCart, type CartLine } from '@/lib/cart';
import { BANK_INFO, OPEN_HOURS } from '@/lib/config';
import { loadCustomer, rememberOrder, saveCustomer } from '@/lib/customer';
import { money, normalizePhone, num } from '@/lib/format';
import { useShop, useTitle } from '@/lib/shop';
import type { Fulfillment, OrderInput, OutOfStockItem, PaymentMethod } from '@/lib/types';

export function CheckoutView() {
  useTitle('Đặt hàng');
  return (
    <CatalogGate
      fallback={
        <div className="container section">
          <SkeletonBlock height={420} />
        </div>
      }
    >
      <Checkout />
    </CatalogGate>
  );
}

type Errors = Partial<Record<'name' | 'phone' | 'address' | 'form', string>>;

function Checkout() {
  const router = useRouter();
  const { info, store, productById } = useShop();
  const cart = useCart();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [fulfillment, setFulfillment] = useState<Fulfillment>('delivery');
  const [payment, setPayment] = useState<PaymentMethod>('cod');
  const [errors, setErrors] = useState<Errors>({});
  const [serverMsg, setServerMsg] = useState<{ message: string; details: string[] } | null>(null);
  const [shortItems, setShortItems] = useState<OutOfStockItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const alertRef = useRef<HTMLDivElement>(null);

  // Điền sẵn thông tin lần trước
  useEffect(() => {
    const c = loadCustomer();
    setName(c.name ?? '');
    setPhone(c.phone ?? '');
    setAddress(c.address ?? '');
  }, []);

  useEffect(() => {
    if (serverMsg || shortItems.length) alertRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [serverMsg, shortItems]);

  if (!cart.ready) return null;
  if (done)
    return (
      <div className="container section">
        <EmptyState icon="✅" title="Đặt hàng thành công">
          <p>Đang chuyển tới trang theo dõi đơn…</p>
        </EmptyState>
      </div>
    );
  if (cart.count === 0)
    return (
      <div className="container section">
        <EmptyState icon="🧺" title="Giỏ hàng đang trống">
          <p>Thêm sản phẩm vào giỏ trước khi đặt hàng.</p>
          <Link href="/" className="btn btn-primary">
            Mua sắm ngay
          </Link>
        </EmptyState>
      </div>
    );

  const min = info!.minDeliveryTotal;
  const belowMin = fulfillment === 'delivery' && cart.subtotal < min;

  const validate = (): Errors => {
    const e: Errors = {};
    if (name.trim().length < 2) e.name = 'Vui lòng nhập họ tên (ít nhất 2 ký tự)';
    if (!normalizePhone(phone)) e.phone = 'Số điện thoại không hợp lệ (vd. 0901 234 567)';
    if (fulfillment === 'delivery' && address.trim().length < 5) e.address = 'Vui lòng nhập địa chỉ giao hàng';
    return e;
  };

  /** Cập nhật giỏ theo số lượng còn lại server báo về. */
  const fixCart = () => {
    const shortMap = new Map(shortItems.map((s) => [s.productId, s.available]));
    const next: CartLine[] = [];
    for (const l of cart.lines) {
      if (!shortMap.has(l.productId)) {
        next.push({ productId: l.productId, barcodeId: l.barcodeId, quantity: l.quantity });
      }
    }
    for (const [productId, available] of shortMap) {
      const step = qtyStep(productById.get(productId) ?? null, null);
      const q = Math.floor(available / step) * step;
      if (q > 0) next.push({ productId, barcodeId: null, quantity: q });
    }
    cart.replaceAll(next);
    setShortItems([]);
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setServerMsg(null);
    setShortItems([]);
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      document.getElementById(`f-${Object.keys(e)[0]}`)?.focus();
      return;
    }
    if (belowMin || cart.hasUnavailable || !store) return;

    const normalizedPhone = normalizePhone(phone)!;
    const body: OrderInput = {
      customer: {
        name: name.trim(),
        phone: normalizedPhone,
        ...(fulfillment === 'delivery' ? { address: address.trim() } : {}),
      },
      fulfillment,
      paymentMethod: payment,
      ...(note.trim() ? { note: note.trim() } : {}),
      items: cart.lines
        .filter((l) => l.available)
        .map((l) => ({ productId: l.productId, ...(l.barcodeId ? { barcodeId: l.barcodeId } : {}), quantity: l.quantity })),
    };

    setSubmitting(true);
    try {
      const res = await api.placeOrder(store.id, body);
      saveCustomer({ name: name.trim(), phone: normalizedPhone, address: address.trim() });
      rememberOrder({ code: res.code, phone: normalizedPhone, total: res.total, createdAt: String(res.createdAt) });
      setDone(true);
      cart.clear();
      router.push(`/don-hang/${res.code}?phone=${encodeURIComponent(normalizedPhone)}&moi=1`);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'OUT_OF_STOCK' && err.outOfStock.length) {
        setShortItems(err.outOfStock);
      } else if (err instanceof ApiError) {
        setServerMsg({
          message: err.status === 429 ? err.message || 'Bạn đặt quá nhiều đơn, vui lòng gọi cửa hàng' : err.message,
          details: err.details,
        });
      } else {
        setServerMsg({ message: 'Có lỗi xảy ra, vui lòng thử lại', details: [] });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container section">
      <nav className="crumbs" aria-label="Đường dẫn">
        <Link href="/gio-hang">Giỏ hàng</Link> <span aria-hidden="true">›</span> <span>Đặt hàng</span>
      </nav>
      <h1 className="page-title">Thông tin đặt hàng</h1>

      <form className="two-col" onSubmit={submit} noValidate>
        <div className="checkout-main">
          <div ref={alertRef}>
            {shortItems.length > 0 && (
              <div className="alert alert-error" role="alert">
                <strong>Một số sản phẩm không đủ hàng:</strong>
                <ul>
                  {shortItems.map((s) => {
                    const p = productById.get(s.productId);
                    return (
                      <li key={s.productId}>
                        {s.name} — {s.available > 0 ? `chỉ còn ${num(s.available)} ${p?.unit ?? ''}` : 'đã hết hàng'}
                      </li>
                    );
                  })}
                </ul>
                <div className="alert-actions">
                  <button type="button" className="btn btn-primary btn-sm" onClick={fixCart}>
                    Cập nhật giỏ theo số còn lại
                  </button>
                  <Link href="/gio-hang" className="btn btn-outline btn-sm">
                    Sửa giỏ hàng
                  </Link>
                </div>
              </div>
            )}
            {serverMsg && (
              <div className="alert alert-error" role="alert">
                <strong>{serverMsg.message}</strong>
                {serverMsg.details.length > 0 && (
                  <ul>
                    {serverMsg.details.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <section className="panel">
            <h2 className="panel-title">1. Người nhận</h2>
            <div className="field">
              <label htmlFor="f-name">Họ và tên *</label>
              <input id="f-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={100} aria-invalid={!!errors.name} aria-describedby={errors.name ? 'e-name' : undefined} />
              {errors.name && <p className="field-err" id="e-name">{errors.name}</p>}
            </div>
            <div className="field">
              <label htmlFor="f-phone">Số điện thoại *</label>
              <input id="f-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="0901 234 567" maxLength={20} aria-invalid={!!errors.phone} aria-describedby={errors.phone ? 'e-phone' : 'h-phone'} />
              {errors.phone ? <p className="field-err" id="e-phone">{errors.phone}</p> : <p className="field-hint" id="h-phone">Dùng để cửa hàng liên hệ và tra cứu đơn.</p>}
            </div>
          </section>

          <section className="panel">
            <h2 className="panel-title">2. Hình thức nhận hàng</h2>
            <div className="options" role="radiogroup" aria-label="Hình thức nhận hàng">
              <label className={`option${fulfillment === 'delivery' ? ' active' : ''}`}>
                <input type="radio" name="fulfillment" checked={fulfillment === 'delivery'} onChange={() => setFulfillment('delivery')} />
                <TruckIcon />
                <span>
                  <strong>Giao tận nơi</strong>
                  <small>Miễn phí, đơn từ {money(min)} · giao trong 2 giờ</small>
                </span>
              </label>
              <label className={`option${fulfillment === 'pickup' ? ' active' : ''}`}>
                <input type="radio" name="fulfillment" checked={fulfillment === 'pickup'} onChange={() => setFulfillment('pickup')} />
                <StoreIcon />
                <span>
                  <strong>Đến lấy tại cửa hàng</strong>
                  <small>Không yêu cầu giá trị tối thiểu</small>
                </span>
              </label>
            </div>
            {fulfillment === 'delivery' ? (
              <div className="field">
                <label htmlFor="f-address">Địa chỉ giao hàng *</label>
                <textarea id="f-address" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="street-address" placeholder="Số nhà, đường, phường/xã, quận/huyện" maxLength={300} aria-invalid={!!errors.address} aria-describedby={errors.address ? 'e-address' : undefined} />
                {errors.address && <p className="field-err" id="e-address">{errors.address}</p>}
                {belowMin && (
                  <p className="alert alert-warn">
                    Đơn giao tận nơi tối thiểu {money(min)}. Mua thêm {money(min - cart.subtotal)} hoặc chọn “Đến lấy tại cửa hàng”.
                  </p>
                )}
              </div>
            ) : (
              store && (
                <div className="store-box">
                  <p>
                    <strong>{store.name}</strong>
                  </p>
                  {store.address && (
                    <p>
                      <PinIcon width={18} height={18} /> {store.address}
                    </p>
                  )}
                  {store.phone && (
                    <p>
                      <PhoneIcon width={18} height={18} /> <a href={`tel:${store.phone.replace(/\s/g, '')}`}>{store.phone}</a>
                    </p>
                  )}
                  <p className="muted small">Mở cửa {OPEN_HOURS}. Vui lòng đến lấy sau khi cửa hàng xác nhận đơn.</p>
                </div>
              )
            )}
          </section>

          <section className="panel">
            <h2 className="panel-title">3. Thanh toán</h2>
            <div className="options" role="radiogroup" aria-label="Phương thức thanh toán">
              <label className={`option${payment === 'cod' ? ' active' : ''}`}>
                <input type="radio" name="payment" checked={payment === 'cod'} onChange={() => setPayment('cod')} />
                <span className="option-emoji" aria-hidden="true">💵</span>
                <span>
                  <strong>Thanh toán khi nhận hàng (COD)</strong>
                  <small>Trả tiền mặt hoặc chuyển khoản lúc nhận</small>
                </span>
              </label>
              <label className={`option${payment === 'bank_transfer' ? ' active' : ''}`}>
                <input type="radio" name="payment" checked={payment === 'bank_transfer'} onChange={() => setPayment('bank_transfer')} />
                <span className="option-emoji" aria-hidden="true">🏦</span>
                <span>
                  <strong>Chuyển khoản</strong>
                  <small>{BANK_INFO}</small>
                </span>
              </label>
            </div>
            {payment === 'bank_transfer' && (
              <p className="note">Nội dung chuyển khoản là <strong>mã đơn hàng</strong> — hiển thị ngay sau khi đặt. Vui lòng chuyển sau khi cửa hàng xác nhận để đúng số tiền cuối cùng.</p>
            )}
          </section>

          <section className="panel">
            <h2 className="panel-title">4. Ghi chú</h2>
            <div className="field">
              <label htmlFor="f-note" className="sr-only">Ghi chú cho cửa hàng</label>
              <textarea id="f-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="VD: Giao giờ trưa, gọi trước khi đến, chọn rau non…" />
            </div>
          </section>
        </div>

        <aside className="panel summary">
          <h2 className="panel-title">Đơn hàng ({cart.count})</h2>
          <ul className="sum-lines">
            {cart.lines.map((l) => (
              <li key={l.key} className={l.available ? '' : 'bad'}>
                <span>
                  {l.product?.name ?? 'Sản phẩm không còn bán'}
                  <small>
                    {num(l.quantity)} {l.unitName} × {money(l.unitPrice)}
                    {!l.available && ' · hết hàng'}
                  </small>
                </span>
                <strong>{money(l.lineTotal)}</strong>
              </li>
            ))}
          </ul>
          <div className="sum-row">
            <span>Tạm tính</span>
            <span>{money(cart.subtotal)}</span>
          </div>
          <div className="sum-row">
            <span>Phí giao hàng</span>
            <span className="ok">{fulfillment === 'delivery' ? 'Miễn phí' : 'Không áp dụng'}</span>
          </div>
          <div className="sum-row sum-total">
            <span>Tổng cộng (dự kiến)</span>
            <strong className="price-lg">{money(cart.subtotal)}</strong>
          </div>
          <p className="note">Giá cuối cùng do cửa hàng xác nhận. Hàng cân ký tính theo khối lượng thực tế.</p>
          {cart.hasUnavailable && (
            <p className="alert alert-warn">
              Giỏ có sản phẩm hết hàng — <Link href="/gio-hang">xoá khỏi giỏ</Link> để tiếp tục.
            </p>
          )}
          <button type="submit" className="btn btn-accent btn-lg btn-block" disabled={submitting || belowMin || cart.hasUnavailable}>
            {submitting ? 'Đang gửi đơn…' : 'Đặt hàng'}
          </button>
          <Link href="/gio-hang" className="btn btn-link btn-block">
            ← Quay lại giỏ hàng
          </Link>
        </aside>
      </form>
    </div>
  );
}
