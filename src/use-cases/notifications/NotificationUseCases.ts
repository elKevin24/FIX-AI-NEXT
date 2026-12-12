import 'server-only';
import { getTenantPrisma } from '@/lib/tenant-prisma';

type TenantDb = ReturnType<typeof getTenantPrisma>;

export class GetMyNotificationsPageUseCase {
  static async execute(
    userId: string,
    tenantId: string,
    page: number,
    limit: number,
    db?: TenantDb
  ) {
    const tenantDb = db ?? getTenantPrisma(tenantId, userId);
    const skip = (page - 1) * limit;

    const [notifications, total] = await Promise.all([
      tenantDb.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip,
      }),
      tenantDb.notification.count({
        where: { userId },
      }),
    ]);

    return {
      notifications,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }
}

export class DeleteMyNotificationUseCase {
  static async execute(
    id: string,
    userId: string,
    tenantId: string,
    db?: TenantDb
  ) {
    const tenantDb = db ?? getTenantPrisma(tenantId, userId);

    return await tenantDb.notification.delete({
      where: { id, userId },
    });
  }
}
