import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DB, type Database } from '../../infra/database/database.module';
import { stores, userStoreRoles } from './iam.schema';
import type { AuthUser } from '../../common/auth';

export type StoreRole = (typeof userStoreRoles.$inferSelect)['role'];

/**
 * Kiểm tra người dùng có quyền ở cửa hàng không (và đúng tenant).
 * Gọi ở đầu mỗi handler có :storeId. Không truyền roles = vai trò nào cũng được.
 */
@Injectable()
export class StoreAccessService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async assert(user: AuthUser, storeId: string, roles?: StoreRole[]): Promise<StoreRole> {
    const [row] = await this.db
      .select({ role: userStoreRoles.role })
      .from(userStoreRoles)
      .innerJoin(stores, eq(stores.id, userStoreRoles.storeId))
      .where(
        and(
          eq(userStoreRoles.userId, user.userId),
          eq(userStoreRoles.storeId, storeId),
          eq(stores.tenantId, user.tenantId),
        ),
      );
    if (!row) throw new ForbiddenException('Không có quyền ở cửa hàng này');
    if (roles && !roles.includes(row.role)) {
      throw new ForbiddenException(`Cần vai trò: ${roles.join(', ')}`);
    }
    return row.role;
  }

  /** Quyền ở cấp tenant (vd. sửa danh mục dùng chung): cần có vai trò phù hợp ở ít nhất một cửa hàng. */
  async assertAnyStore(user: AuthUser, roles: StoreRole[]): Promise<void> {
    const rows = await this.db
      .select({ role: userStoreRoles.role })
      .from(userStoreRoles)
      .innerJoin(stores, eq(stores.id, userStoreRoles.storeId))
      .where(and(eq(userStoreRoles.userId, user.userId), eq(stores.tenantId, user.tenantId)));
    if (!rows.some((r) => roles.includes(r.role))) {
      throw new ForbiddenException(`Cần vai trò: ${roles.join(', ')}`);
    }
  }
}
