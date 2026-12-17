'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ApiError, errorMessage } from '@/lib/api';

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function Loading({ text = 'Đang tải…' }: { text?: string }) {
  return (
    <div className="state">
      <span className="spinner" /> {text}
    </div>
  );
}

export function Empty({ children = 'Chưa có dữ liệu' }: { children?: ReactNode }) {
  return <div className="state empty">{children}</div>;
}

/** Hiển thị lỗi tải dữ liệu; 403 hiển thị thông báo quyền thân thiện. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (error instanceof ApiError && error.forbidden) {
    return (
      <div className="state forbidden">
        <strong>Bạn không có quyền xem mục này.</strong>
        <p className="muted">
          Trang quản lý dành cho chủ cửa hàng / quản lý. Tài khoản thu ngân chỉ dùng máy bán hàng (POS). ({error.message})
        </p>
      </div>
    );
  }
  return (
    <div className="state error">
      <strong>Không tải được dữ liệu.</strong> <span>{errorMessage(error)}</span>
      {onRetry && (
        <button className="btn btn-sm" onClick={onRetry}>
          Thử lại
        </button>
      )}
    </div>
  );
}

/** Bọc phần nội dung: loading / lỗi / rỗng / dữ liệu */
export function AsyncBlock<T>({
  state,
  empty,
  isEmpty,
  children,
}: {
  state: { data: T | undefined; error: unknown; loading: boolean; reload: () => void };
  empty?: ReactNode;
  isEmpty?: (d: T) => boolean;
  children: (d: T) => ReactNode;
}) {
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />;
  if (state.data === undefined) return state.loading ? <Loading /> : null;
  if (isEmpty?.(state.data)) return <Empty>{empty}</Empty>;
  return (
    <div className={state.loading ? 'reloading' : undefined}>
      {children(state.data)}
    </div>
  );
}

export type Tone = 'neutral' | 'green' | 'amber' | 'red' | 'blue' | 'purple' | 'gray';

export function Badge({ tone = 'neutral', children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span className={`badge badge-${tone}`} title={title}>
      {children}
    </span>
  );
}

export function StatCard({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: Tone }) {
  return (
    <div className={`stat-card${tone ? ` stat-${tone}` : ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

export function AlertCard({ href, count, label, desc, tone }: { href: string; count: number; label: string; desc: string; tone: Tone }) {
  return (
    <Link href={href} className={`alert-card ${count > 0 ? `alert-${tone}` : 'alert-ok'}`}>
      <div className="alert-count">{count}</div>
      <div>
        <div className="alert-label">{label}</div>
        <div className="alert-desc">{count > 0 ? desc : 'Không có vấn đề'}</div>
      </div>
      <span className="alert-arrow">›</span>
    </Link>
  );
}

export function Tabs<K extends string>({ tabs, value, onChange }: { tabs: { key: K; label: ReactNode }[]; value: K; onChange: (k: K) => void }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.key} role="tab" aria-selected={value === t.key} className={`tab${value === t.key ? ' active' : ''}`} onClick={() => onChange(t.key)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, required, hint, children, className }: { label: string; required?: boolean; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`field${className ? ` ${className}` : ''}`}>
      <span>
        {label} {required && <em className="req">*</em>}
      </span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}

export function InfoBox({ tone = 'blue', title, children }: { tone?: Tone; title?: ReactNode; children: ReactNode }) {
  return (
    <div className={`info-box info-${tone}`}>
      {title && <strong>{title}</strong>}
      <div>{children}</div>
    </div>
  );
}

/** Ngày còn lại tới hạn dùng → huy hiệu màu */
export function DaysLeftBadge({ days }: { days: number | null }) {
  if (days === null) return <span className="muted">—</span>;
  if (days < 0) return <Badge tone="red">Hết hạn {-days} ngày</Badge>;
  if (days === 0) return <Badge tone="red">Hết hạn hôm nay</Badge>;
  if (days <= 3) return <Badge tone="red">Còn {days} ngày</Badge>;
  if (days <= 7) return <Badge tone="amber">Còn {days} ngày</Badge>;
  return <Badge tone="gray">Còn {days} ngày</Badge>;
}
