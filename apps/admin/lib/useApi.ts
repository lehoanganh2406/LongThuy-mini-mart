'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface ApiState<T> {
  data: T | undefined;
  error: unknown;
  loading: boolean;
  reload: () => void;
  setData: (d: T) => void;
}

/**
 * Gọi API khi deps thay đổi. Bỏ qua kết quả cũ nếu deps đổi giữa chừng.
 * fn = null → không gọi (vd. chưa chọn cửa hàng).
 */
export function useApi<T>(fn: (() => Promise<T>) | null, deps: unknown[]): ApiState<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState<boolean>(!!fn);
  const [tick, setTick] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    const f = fnRef.current;
    if (!f) {
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    setError(null);
    f()
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(e))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload, setData };
}

/** Giá trị trễ (debounce) cho ô tìm kiếm */
export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Đọc query string một lần sau khi mount (tránh useSearchParams + Suspense) */
export function useInitialQuery(): URLSearchParams {
  const [q, setQ] = useState<URLSearchParams>(() => new URLSearchParams());
  useEffect(() => {
    setQ(new URLSearchParams(window.location.search));
  }, []);
  return q;
}
