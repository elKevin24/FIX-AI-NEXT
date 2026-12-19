import 'server-only';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import {
  type INotificationRepository,
  PrismaNotificationRepository,
} from '@/lib/repositories';

type TenantDb = ReturnType<typeof getTenantPrisma>;

export class GetMyNotificationsPageUseCase {
  static async execute(
    userId: string,
    tenantId: string,
    page: number,
    limit: number,
    db?: TenantDb,
    repo?: INotificationRepository
  ) {
    const notificationRepo = repo ?? new PrismaNotificationRepository(tenantId, userId, db);
    const skip = (page - 1) * limit;

    const { notifications, total } = await notificationRepo.findByUserPaginated(userId, skip, limit);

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
    db?: TenantDb,
    repo?: INotificationRepository
  ) {
    const notificationRepo = repo ?? new PrismaNotificationRepository(tenantId, userId, db);

    return await notificationRepo.deleteOwned(id, userId);
  }
}
