import 'reflect-metadata';
import { mkdirSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { raw } from 'express';
import { AppModule } from './app.module';
import { MAX_IMAGE_BYTES, MEDIA_DIR, MEDIA_URL_PREFIX } from './modules/media/media.service';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.setGlobalPrefix('api');
  app.enableCors({
    origin: (process.env.CORS_ORIGINS ?? '').split(',').filter(Boolean),
  });
  // Tải ảnh: nhận body nhị phân cho đúng route này
  app.use('/api/media/images', raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: MAX_IMAGE_BYTES + 1024 }));
  // Phục vụ ảnh: tên file ngẫu nhiên, không đổi → cache lâu
  mkdirSync(MEDIA_DIR, { recursive: true });
  app.useStaticAssets(MEDIA_DIR, { prefix: `${MEDIA_URL_PREFIX}/`, maxAge: '365d', immutable: true, index: false, dotfiles: 'deny' });
  app.enableShutdownHooks();
  const port = Number(process.env.API_PORT ?? 3001);
  await app.listen(port);
  console.log(`API chạy tại http://localhost:${port}/api`);
}
bootstrap();
