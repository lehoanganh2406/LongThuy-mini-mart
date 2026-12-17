import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { and, eq } from 'drizzle-orm';
import { DB, type Database } from '../../infra/database/database.module';
import { stores, tenants, userStoreRoles, users } from './iam.schema';
import { verifyPassword } from './password';
import type { AuthUser } from '../../common/auth';

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(JwtService) private readonly jwt: JwtService,
  ) {}

  async login(tenantCode: string, username: string, password: string) {
    const [row] = await this.db
      .select({ user: users, tenantId: tenants.id })
      .from(users)
      .innerJoin(tenants, eq(tenants.id, users.tenantId))
      .where(and(eq(tenants.code, tenantCode), eq(users.username, username)));

    // Cùng một thông báo cho mọi trường hợp → không lộ tài khoản nào tồn tại
    if (!row || !row.user.isActive || !(await verifyPassword(password, row.user.passwordHash))) {
      throw new UnauthorizedException('Sai cửa hàng, tên đăng nhập hoặc mật khẩu');
    }

    const payload: AuthUser = { userId: row.user.id, tenantId: row.tenantId };
    return {
      accessToken: await this.jwt.signAsync(payload),
      user: { id: row.user.id, fullName: row.user.fullName },
      stores: await this.storesOf(row.user.id),
    };
  }

  storesOf(userId: string) {
    return this.db
      .select({ id: stores.id, name: stores.name, role: userStoreRoles.role })
      .from(userStoreRoles)
      .innerJoin(stores, eq(stores.id, userStoreRoles.storeId))
      .where(and(eq(userStoreRoles.userId, userId), eq(stores.isActive, true)));
  }
}
