'use client';

import { num } from '@/lib/format';

interface Props {
  value: number;
  step: number;
  min?: number;
  max?: number;
  unit?: string;
  label: string;
  onChange: (v: number) => void;
  size?: 'sm' | 'md';
}

/** Bộ tăng/giảm số lượng. Giảm dưới min → gọi onChange(0) nếu min=0 cho phép xoá. */
export function QtyStepper({ value, step, min = 0, max = 999, unit, label, onChange, size = 'md' }: Props) {
  const dec = () => onChange(Math.max(min, Math.round((value - step) * 1000) / 1000));
  const inc = () => onChange(Math.min(max, Math.round((value + step) * 1000) / 1000));
  return (
    <div className={`stepper stepper-${size}`} role="group" aria-label={label}>
      <button type="button" onClick={dec} disabled={value <= min} aria-label={`Giảm số lượng ${label}`}>
        −
      </button>
      <span className="stepper-value" aria-live="polite">
        {num(value)}
        {unit && <small> {unit}</small>}
      </span>
      <button type="button" onClick={inc} disabled={value >= max} aria-label={`Tăng số lượng ${label}`}>
        +
      </button>
    </div>
  );
}
