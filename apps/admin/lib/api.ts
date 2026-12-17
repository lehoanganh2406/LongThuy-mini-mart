import { clearSession, getToken } from './session';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

export interface FieldError {
  path: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly errors: FieldError[] = [],
    readonly body: unknown = null,
  ) {
    super(message);
  }

  get forbidden() {
    return this.status === 403;
  }
}

type Query = Record<string, string | number | boolean | null | undefined>;

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Query;
  /** Không chuyển về /login khi 401 (dùng cho chính request đăng nhập) */
  noAuthRedirect?: boolean;
}

function buildUrl(path: string, query?: Query) {
  const url = new URL(API_URL.replace(/\/$/, '') + path);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    }
  }
  return url.toString();
}

function messageFrom(body: unknown, status: number): string {
  if (body && typeof body === 'object') {
    const b = body as { message?: unknown; errors?: FieldError[]; products?: { lineNo: number; name: string }[] };
    let msg = Array.isArray(b.message) ? b.message.join('; ') : typeof b.message === 'string' ? b.message : '';
    if (b.errors?.length) msg += ': ' + b.errors.map((e) => (e.path ? `${e.path} — ${e.message}` : e.message)).join('; ');
    if (b.products?.length) msg += ': ' + b.products.map((p) => `dòng ${p.lineNo} ${p.name}`).join(', ');
    if (msg) return msg;
  }
  if (status === 403) return 'Bạn không có quyền thực hiện thao tác này';
  if (status === 404) return 'Không tìm thấy dữ liệu';
  if (status >= 500) return 'Máy chủ gặp lỗi, vui lòng thử lại';
  return `Lỗi ${status}`;
}

export async function api<T = unknown>(path: string, opts: Options = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

  let res: Response;
  try {
    res = await fetch(buildUrl(path, opts.query), {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError('Không kết nối được máy chủ. Kiểm tra mạng hoặc API.', 0);
  }

  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (res.status === 401 && !opts.noAuthRedirect) {
    clearSession();
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
      window.location.href = '/login?expired=1';
    }
    throw new ApiError('Phiên đăng nhập đã hết hạn', 401, [], body);
  }

  if (!res.ok) {
    const errors = (body && typeof body === 'object' && 'errors' in body ? (body as { errors: FieldError[] }).errors : []) ?? [];
    throw new ApiError(messageFrom(body, res.status), res.status, errors, body);
  }
  return body as T;
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  return String(e);
}
