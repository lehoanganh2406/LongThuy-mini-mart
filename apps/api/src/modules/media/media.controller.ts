import { BadRequestException, Controller, Inject, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser, type AuthUser } from '../../common/auth';
import { StoreAccessService } from '../iam/store-access.service';
import { MediaService } from './media.service';

@Controller('media')
export class MediaController {
  constructor(
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(StoreAccessService) private readonly access: StoreAccessService,
  ) {}

  /**
   * Tải ảnh lên: body là nội dung ảnh thô (Content-Type: image/jpeg | image/png | image/webp).
   * Trang quản lý thu nhỏ & nén ảnh ở trình duyệt trước khi gửi → không cần thư viện xử lý ảnh phía server.
   */
  @Post('images')
  async upload(@CurrentUser() user: AuthUser, @Req() req: Request) {
    await this.access.assertAnyStore(user, ['owner', 'manager']);
    if (!Buffer.isBuffer(req.body)) throw new BadRequestException('Gửi ảnh với Content-Type image/jpeg, image/png hoặc image/webp');
    return this.media.saveImage(user.tenantId, req.body);
  }
}
