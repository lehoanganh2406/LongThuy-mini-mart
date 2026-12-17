export const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api').replace(/\/$/, '');
export const TENANT = process.env.NEXT_PUBLIC_SHOP_TENANT || 'demo';
export const BANK_INFO = process.env.NEXT_PUBLIC_SHOP_BANK || 'Vietcombank · 0123456789 · LONG THUY MART';
export const OPEN_HOURS = '06:00 – 22:00';

/** Ảnh lưu trên server API trả về dạng "/api/media/..." → ghép với địa chỉ (origin) của API. */
export function mediaUrl(url: string): string {
  return url.startsWith('/') ? new URL(API_URL).origin + url : url;
}

/** Ảnh minh họa (tạo bằng AI, nằm trong thư mục catalog/) — không phải ảnh chụp sản phẩm thật. */
export const isIllustration = (url: string) => url.includes('/catalog/');
