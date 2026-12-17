import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

/** Thông tin người dùng đã đăng nhập, lấy từ JWT. */
export interface AuthUser {
  userId: string;
  tenantId: string;
}

export const IS_PUBLIC = 'isPublic';
/** Bỏ qua kiểm tra đăng nhập (login, health). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user,
);
