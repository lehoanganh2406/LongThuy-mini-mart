/**
 * Gọi API. Phân biệt rõ 2 loại lỗi vì hàng đợi đồng bộ xử lý khác nhau:
 *  - NetworkError: mất mạng / timeout / server không phản hồi → thử lại sau.
 *  - ApiError: server đã trả lời với mã lỗi (status + body) → tùy mã.
 */
import { storage } from './storage';

export const API_URL: string = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:3001/api';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: any,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
  get code(): string | undefined {
    return this.body && typeof this.body === 'object' ? this.body.code : undefined;
  }
}

export class NetworkError extends Error {
  constructor(message = 'Không kết nối được máy chủ') {
    super(message);
    this.name = 'NetworkError';
  }
}

let unauthorizedHandler: (() => void) | null = null;
/** 401 → App quay về màn đăng nhập (outbox trong IndexedDB vẫn giữ nguyên). */
export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

/** Lần gần nhất gọi được server hay không — để thanh trạng thái hiển thị. */
type ReachListener = (reachable: boolean) => void;
const reachListeners = new Set<ReachListener>();
export function onReachabilityChange(fn: ReachListener) {
  reachListeners.add(fn);
  return () => reachListeners.delete(fn);
}
function setReachable(v: boolean) {
  reachListeners.forEach((fn) => fn(v));
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH';
  body?: unknown;
  timeoutMs?: number;
  /** Không gắn token và không coi 401 là hết phiên (dùng cho đăng nhập). */
  anonymous?: boolean;
}

/** Ghép thông báo lỗi tiếng Việt từ body lỗi chuẩn của API. */
function errorMessage(status: number, body: any): string {
  if (body && typeof body === 'object') {
    const msg = Array.isArray(body.message) ? body.message.join('; ') : body.message;
    if (Array.isArray(body.errors) && body.errors.length) {
      return `${msg}: ${body.errors.map((e: any) => `${e.path}: ${e.message}`).join('; ')}`;
    }
    if (msg) return String(msg);
  }
  return `Lỗi máy chủ (${status})`;
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (!opts.anonymous) {
    const token = storage.getSession()?.token;
    if (token) headers.authorization = `Bearer ${token}`;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 15000);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: ctrl.signal,
    });
  } catch {
    setReachable(false);
    throw new NetworkError();
  } finally {
    clearTimeout(timer);
  }
  setReachable(true);

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) {
    if (res.status === 401 && !opts.anonymous) unauthorizedHandler?.();
    throw new ApiError(res.status, data, errorMessage(res.status, data));
  }
  return { status: res.status, data: data as T };
}

export async function get<T>(path: string, timeoutMs?: number): Promise<T> {
  return (await request<T>(path, { timeoutMs })).data;
}

export async function post<T>(path: string, body: unknown): Promise<T> {
  return (await request<T>(path, { method: 'POST', body })).data;
}
