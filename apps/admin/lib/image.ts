import { API_URL, ApiError } from './api';
import { getToken } from './session';

/** Ảnh lưu trên server API ("/api/media/...") → địa chỉ đầy đủ để hiển thị. */
export function mediaUrl(url: string): string {
  return url.startsWith('/') ? new URL(API_URL).origin + url : url;
}

/** Ảnh minh họa (AI, thư mục catalog/) — chưa phải ảnh chụp thật. */
export const isIllustration = (url: string | null | undefined) => !!url && url.includes('/catalog/');

/**
 * Thu nhỏ & nén ảnh ngay trên trình duyệt (cạnh dài tối đa `max` px, WebP chất lượng 0.85).
 * Ảnh chụp điện thoại 3–8MB → thường còn 50–150KB, server không cần thư viện xử lý ảnh.
 */
export async function compressImage(file: File, max = 800): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; // ảnh PNG trong suốt → nền trắng như ảnh sản phẩm
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const toBlob = (type: string) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, 0.85));
  // Trình duyệt không mã hóa được WebP sẽ trả về PNG → dùng JPEG thay thế
  const webp = await toBlob('image/webp');
  const blob = webp && webp.type === 'image/webp' ? webp : await toBlob('image/jpeg');
  if (!blob) throw new Error('Không xử lý được ảnh này');
  return blob;
}

/** Tải ảnh lên API, trả về URL ("/api/media/..."). */
export async function uploadImage(file: File): Promise<string> {
  const blob = await compressImage(file);
  const res = await fetch(`${API_URL.replace(/\/$/, '')}/media/images`, {
    method: 'POST',
    headers: { 'Content-Type': blob.type, Authorization: `Bearer ${getToken() ?? ''}` },
    body: blob,
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError((body && body.message) || `Tải ảnh lỗi (${res.status})`, res.status, [], body);
  return (body as { url: string }).url;
}
