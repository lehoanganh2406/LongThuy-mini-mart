import { Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Public, type AuthUser } from '../../common/auth';
import { ZodPipe } from '../../common/zod.pipe';
import { AuthService } from './auth.service';

const LoginBody = z.object({
  tenant: z.string().min(1),
  username: z.string().min(1),
  password: z.string().min(1),
});

@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  login(@Body(new ZodPipe(LoginBody)) body: z.infer<typeof LoginBody>) {
    return this.auth.login(body.tenant, body.username, body.password);
  }

  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    return { ...user, stores: await this.auth.storesOf(user.userId) };
  }
}
