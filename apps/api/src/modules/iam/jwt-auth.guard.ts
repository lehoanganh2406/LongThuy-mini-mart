import { CanActivate, ExecutionContext, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC, type AuthUser } from '../../common/auth';

/** Guard toàn cục: mọi route cần Bearer token, trừ route gắn @Public(). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(JwtService) private readonly jwt: JwtService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest();
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Chưa đăng nhập');
    try {
      const payload = await this.jwt.verifyAsync<AuthUser>(token);
      req.user = { userId: payload.userId, tenantId: payload.tenantId } satisfies AuthUser;
      return true;
    } catch {
      throw new UnauthorizedException('Phiên đăng nhập hết hạn hoặc không hợp lệ');
    }
  }
}
