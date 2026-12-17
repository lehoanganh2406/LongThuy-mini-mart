'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { loadCustomer, loadRecentOrders, type RecentOrder } from '@/lib/customer';
import { dateTime, money, normalizePhone } from '@/lib/format';
import { useTitle } from '@/lib/shop';

export function LookupView() {
  useTitle('Tra cứu đơn hàng');
  const router = useRouter();
  const [code, setCode] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<{ code?: string; phone?: string }>({});
  const [recent, setRecent] = useState<RecentOrder[]>([]);

  useEffect(() => {
    setRecent(loadRecentOrders());
    setPhone(loadCustomer().phone ?? '');
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    const p = normalizePhone(phone);
    const errs: typeof errors = {};
    if (!/^[A-Z0-9]{4,20}$/.test(c)) errs.code = 'Nhập mã đơn hàng (vd. OL7K2M9Q)';
    if (!p) errs.phone = 'Số điện thoại không hợp lệ';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    router.push(`/don-hang/${c}?phone=${encodeURIComponent(p!)}`);
  };

  return (
    <div className="container section narrow">
      <h1 className="page-title">Tra cứu đơn hàng</h1>
      <form className="panel" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="t-code">Mã đơn hàng</label>
          <input id="t-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="VD: OL7K2M9Q" autoCapitalize="characters" autoComplete="off" aria-invalid={!!errors.code} aria-describedby={errors.code ? 'te-code' : undefined} className="upper" />
          {errors.code && <p className="field-err" id="te-code">{errors.code}</p>}
        </div>
        <div className="field">
          <label htmlFor="t-phone">Số điện thoại đặt hàng</label>
          <input id="t-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="0901 234 567" aria-invalid={!!errors.phone} aria-describedby={errors.phone ? 'te-phone' : undefined} />
          {errors.phone && <p className="field-err" id="te-phone">{errors.phone}</p>}
        </div>
        <button type="submit" className="btn btn-primary btn-lg btn-block">
          Tra cứu
        </button>
      </form>

      {recent.length > 0 && (
        <section className="panel">
          <h2 className="panel-title">Đơn đã đặt trên thiết bị này</h2>
          <ul className="recent">
            {recent.map((o) => (
              <li key={o.code}>
                <Link href={`/don-hang/${o.code}?phone=${encodeURIComponent(o.phone)}`}>
                  <span>
                    <strong>{o.code}</strong>
                    <small>{dateTime(o.createdAt)}</small>
                  </span>
                  <span>{money(o.total)} ›</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
