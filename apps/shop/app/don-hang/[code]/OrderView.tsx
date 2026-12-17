'use client';

import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { CheckIcon, PhoneIcon } from '@/components/Icons';
import { SkeletonBlock } from '@/components/Skeleton';
import { EmptyState } from '@/components/States';
import { api, ApiError } from '@/lib/api';
import { BANK_INFO } from '@/lib/config';
import { dateTime, money, normalizePhone, num } from '@/lib/format';
import { useTitle } from '@/lib/shop';
import type { TrackedOrder } from '@/lib/types';

const REFRESH_MS = 30_000;
const isFinal = (s: TrackedOrder['status']) => s === 'completed' || s === 'cancelled';

export function OrderView() {
  const { code } = useParams<{ code: string }>();
  const params = useSearchParams();
  const phone = params.get('phone') ?? '';
  const isNew = params.get('moi') === '1';
  useTitle(`Đơn ${code.toUpperCase()}`);

  if (!phone) return <PhoneForm code={code} />;
  return <Order code={code} phone={phone} isNew={isNew} />;
}

/** Thiếu số điện thoại trên URL → hỏi lại. */
function PhoneForm({ code }: { code: string }) {
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [err, setErr] = useState('');
  return (
    <div className="container section narrow">
      <h1 className="page-title">Đơn {code.toUpperCase()}</h1>
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          const p = normalizePhone(phone);
          if (!p) return setErr('Số điện thoại không hợp lệ');
          router.replace(`/don-hang/${code}?phone=${encodeURIComponent(p)}`);
        }}
      >
        <div className="field">
          <label htmlFor="o-phone">Nhập số điện thoại đặt hàng để xem đơn</label>
          <input id="o-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!err} />
          {err && <p className="field-err">{err}</p>}
        </div>
        <button className="btn btn-primary btn-block" type="submit">
          Xem đơn hàng
        </button>
      </form>
    </div>
  );
}

function Order({ code, phone, isNew }: { code: string; phone: string; isNew: boolean }) {
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const fetchOrder = useCallback(async () => {
    setRefreshing(true);
    try {
      const o = await api.track(code, phone);
      setOrder(o);
      setError(null);
      setUpdatedAt(new Date());
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, 'Có lỗi xảy ra'));
    } finally {
      setRefreshing(false);
    }
  }, [code, phone]);

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  // Tự làm mới mỗi 30 giây khi đơn chưa kết thúc
  useEffect(() => {
    if (!order || isFinal(order.status)) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') fetchOrder();
    }, REFRESH_MS);
    return () => clearInterval(t);
  }, [order, fetchOrder]);

  if (!order && error)
    return (
      <div className="container section">
        <EmptyState icon={error.status === 404 ? '🔎' : '📡'} title={error.status === 404 ? 'Không tìm thấy đơn hàng' : 'Không tải được đơn hàng'}>
          <p>{error.message}</p>
          <div className="row-gap">
            {error.status !== 404 && (
              <button type="button" className="btn btn-primary" onClick={fetchOrder}>
                Thử lại
              </button>
            )}
            <Link href="/tra-cuu" className="btn btn-outline">
              Tra cứu đơn khác
            </Link>
          </div>
        </EmptyState>
      </div>
    );

  if (!order)
    return (
      <div className="container section narrow" aria-busy="true">
        <SkeletonBlock height={120} />
        <div style={{ height: 16 }} />
        <SkeletonBlock height={260} />
      </div>
    );

  const showBank = order.paymentMethod === 'bank_transfer' && order.status !== 'cancelled';

  return (
    <div className="container section narrow">
      {isNew && order.status === 'new' && (
        <div className="success-banner" role="status">
          <span className="success-check" aria-hidden="true">
            <CheckIcon width={28} height={28} />
          </span>
          <div>
            <strong>Đặt hàng thành công!</strong>
            <p>Cửa hàng sẽ gọi xác nhận trong ít phút. Lưu lại mã đơn để tra cứu.</p>
          </div>
        </div>
      )}

      <div className="order-head">
        <div>
          <p className="muted small">Mã đơn hàng</p>
          <h1 className="order-code">{order.code}</h1>
          <p className="muted small">Đặt lúc {dateTime(order.createdAt)}</p>
        </div>
        <StatusPill status={order.status} fulfillment={order.fulfillment} />
      </div>

      <section className="panel">
        <Timeline order={order} />
        {!isFinal(order.status) && (
          <p className="muted small refresh-note">
            Tự động cập nhật mỗi 30 giây{updatedAt && ` · lần cuối ${dateTime(updatedAt.toISOString()).slice(0, 5)}`} ·{' '}
            <button type="button" className="btn-link-inline" onClick={fetchOrder} disabled={refreshing}>
              {refreshing ? 'Đang cập nhật…' : 'Cập nhật ngay'}
            </button>
          </p>
        )}
      </section>

      {showBank && (
        <section className="panel bank">
          <h2 className="panel-title">🏦 Thông tin chuyển khoản</h2>
          <dl className="kv">
            <dt>Tài khoản</dt>
            <dd>{BANK_INFO}</dd>
            <dt>Số tiền</dt>
            <dd>
              <strong>{money(order.total)}</strong>
            </dd>
            <dt>Nội dung</dt>
            <dd>
              <code className="copy">{order.code}</code>{' '}
              <CopyButton text={order.code} />
            </dd>
          </dl>
          <p className="note">Vui lòng ghi đúng nội dung là mã đơn để cửa hàng đối soát. Nếu cửa hàng điều chỉnh giá khi soạn hàng, số tiền sẽ được cập nhật tại đây.</p>
        </section>
      )}

      <section className="panel">
        <h2 className="panel-title">Sản phẩm</h2>
        <ul className="sum-lines">
          {order.lines.map((l, i) => (
            <li key={i}>
              <span>
                {l.name}
                <small>
                  {num(Number(l.quantity))} {l.unitName} × {money(Number(l.unitPrice))}
                </small>
              </span>
              <strong>{money(Number(l.lineTotal))}</strong>
            </li>
          ))}
        </ul>
        <div className="sum-row sum-total">
          <span>Tổng cộng</span>
          <strong className="price-lg">{money(Number(order.total))}</strong>
        </div>
      </section>

      <section className="panel">
        <h2 className="panel-title">Thông tin nhận hàng</h2>
        <dl className="kv">
          <dt>Người nhận</dt>
          <dd>{order.customerName}</dd>
          <dt>Hình thức</dt>
          <dd>{order.fulfillment === 'delivery' ? 'Giao tận nơi' : 'Đến lấy tại cửa hàng'}</dd>
          {order.address && (
            <>
              <dt>Địa chỉ</dt>
              <dd>{order.address}</dd>
            </>
          )}
          <dt>Thanh toán</dt>
          <dd>{order.paymentMethod === 'cod' ? 'Thanh toán khi nhận hàng (COD)' : 'Chuyển khoản'}</dd>
          {order.note && (
            <>
              <dt>Ghi chú</dt>
              <dd>{order.note}</dd>
            </>
          )}
          <dt>Cửa hàng</dt>
          <dd>{order.store.name}</dd>
        </dl>
        {order.store.phone && (
          <a href={`tel:${order.store.phone.replace(/\s/g, '')}`} className="btn btn-outline btn-block hotline">
            <PhoneIcon width={18} height={18} /> Gọi cửa hàng: {order.store.phone}
          </a>
        )}
      </section>

      <div className="row-gap center">
        <Link href="/" className="btn btn-primary">
          Tiếp tục mua sắm
        </Link>
        <Link href="/tra-cuu" className="btn btn-link">
          Tra cứu đơn khác
        </Link>
      </div>
    </div>
  );
}

function StatusPill({ status, fulfillment }: { status: TrackedOrder['status']; fulfillment: TrackedOrder['fulfillment'] }) {
  const label: Record<TrackedOrder['status'], string> = {
    new: 'Chờ xác nhận',
    confirmed: fulfillment === 'pickup' ? 'Sẵn sàng lấy' : 'Đã xác nhận',
    delivering: 'Đang giao',
    completed: 'Hoàn tất',
    cancelled: 'Đã hủy',
  };
  return <span className={`pill pill-${status}`}>{label[status]}</span>;
}

function Timeline({ order }: { order: TrackedOrder }) {
  if (order.status === 'cancelled') {
    return (
      <div className="cancelled">
        <span className="cancelled-icon" aria-hidden="true">
          ✕
        </span>
        <div>
          <strong>Đơn hàng đã bị hủy</strong>
          {order.cancelledAt && <p className="muted small">{dateTime(order.cancelledAt)}</p>}
          {order.cancelReason && <p>Lý do: {order.cancelReason}</p>}
          <p className="small">Nếu cần hỗ trợ, vui lòng gọi cửa hàng.</p>
        </div>
      </div>
    );
  }
  const pickup = order.fulfillment === 'pickup';
  const steps = [
    { label: 'Đã đặt hàng', time: order.createdAt, desc: 'Cửa hàng đã nhận được đơn' },
    { label: 'Cửa hàng xác nhận', time: order.confirmedAt, desc: 'Đã soạn hàng & chốt giá' },
    pickup
      ? { label: 'Sẵn sàng lấy hàng', time: order.confirmedAt, desc: 'Mời bạn đến cửa hàng nhận hàng' }
      : { label: 'Đang giao hàng', time: null, desc: 'Shipper đang trên đường tới' },
    { label: 'Hoàn tất', time: order.completedAt, desc: pickup ? 'Bạn đã nhận hàng' : 'Đã giao thành công' },
  ];
  const reached =
    order.status === 'new' ? 0
    : order.status === 'confirmed' ? (pickup ? 2 : 1)
    : order.status === 'delivering' ? 2
    : 3;

  return (
    <ol className="timeline">
      {steps.map((s, i) => {
        const state = i < reached ? 'done' : i === reached ? (order.status === 'completed' ? 'done' : 'current') : 'todo';
        return (
          <li key={s.label} className={`tl tl-${state}`} aria-current={state === 'current' ? 'step' : undefined}>
            <span className="tl-dot" aria-hidden="true">
              {state === 'done' ? '✓' : i + 1}
            </span>
            <div>
              <strong>{s.label}</strong>
              <p className="muted small">{state !== 'todo' ? (s.time ? dateTime(s.time) : s.desc) : s.desc}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-outline btn-xs"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(
          () => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          },
          () => {},
        );
      }}
    >
      {copied ? 'Đã chép' : 'Sao chép'}
    </button>
  );
}
