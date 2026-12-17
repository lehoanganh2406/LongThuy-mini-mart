import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

/** Thư mục lưu ảnh (production: mount volume để không mất khi cập nhật container). */
export const MEDIA_DIR = resolve(process.env.MEDIA_DIR ?? join(__dirname, '../../../uploads'));
/** Đường dẫn công khai: ảnh được phục vụ tại /api/media/<tenantId>/<file> */
export const MEDIA_URL_PREFIX = '/api/media';
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/** Nhận diện định dạng bằng magic bytes — không tin Content-Type hay đuôi file do client gửi. */
export function detectImageType(buf: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

@Injectable()
export class MediaService {
  /** Lưu ảnh của tenant, trả về URL tương đối (/api/media/...). Tên file ngẫu nhiên → không đoán/ghi đè được. */
  async saveImage(tenantId: string, data: Buffer): Promise<{ url: string; bytes: number }> {
    if (data.length === 0) throw new BadRequestException('Ảnh trống');
    if (data.length > MAX_IMAGE_BYTES) throw new BadRequestException('Ảnh quá lớn (tối đa 2MB) — hãy thu nhỏ trước khi tải lên');
    const ext = detectImageType(data);
    if (!ext) throw new BadRequestException('Chỉ nhận ảnh JPEG, PNG hoặc WebP');
    const dir = join(MEDIA_DIR, tenantId);
    await mkdir(dir, { recursive: true });
    const name = `${randomUUID()}.${ext}`;
    await writeFile(join(dir, name), data);
    return { url: `${MEDIA_URL_PREFIX}/${tenantId}/${name}`, bytes: data.length };
  }
}
