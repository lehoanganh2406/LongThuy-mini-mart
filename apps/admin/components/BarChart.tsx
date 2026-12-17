import { formatMoney } from '@/lib/format';

export interface Bar {
  label: string;
  value: number;
  sub?: string;
}

/** Biểu đồ cột đơn giản bằng div — không dùng thư viện */
export function BarChart({ bars, height = 180, format = formatMoney }: { bars: Bar[]; height?: number; format?: (n: number) => string }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  return (
    <div className="barchart" style={{ height: height + 48 }}>
      {bars.map((b) => (
        <div key={b.label} className="bar-col" title={`${b.label}: ${format(b.value)}`}>
          <div className="bar-value">{b.value > 0 ? shortMoney(b.value) : ''}</div>
          <div className="bar-track" style={{ height }}>
            <div className="bar" style={{ height: `${(b.value / max) * 100}%` }} />
          </div>
          <div className="bar-label">{b.label}</div>
          {b.sub && <div className="bar-sub">{b.sub}</div>}
        </div>
      ))}
    </div>
  );
}

/** Thanh ngang tỉ lệ (dùng trong bảng) */
export function HBar({ value, max, tone = 'blue' }: { value: number; max: number; tone?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="hbar">
      <div className={`hbar-fill hbar-${tone}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function shortMoney(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}tr`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
  return String(n);
}
