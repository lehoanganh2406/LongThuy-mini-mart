import { Module } from '@nestjs/common';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';

/** Ảnh sản phẩm: tải lên (owner/manager) và phục vụ tĩnh tại /api/media (đăng ký trong main.ts). */
@Module({
  controllers: [MediaController],
  providers: [MediaService],
  exports: [MediaService],
})
export class MediaModule {}
