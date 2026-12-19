import 'server-only';
import type { Notification, Prisma } from '@prisma/client';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import type {
  INotificationRepository,
  NotificationPageResult,
} from '../interfaces/notification.repository.interface';

export class PrismaNotificationRepository implements INotificationRepository {
  constructor(
    private readonly tenantId: string,
    private readonly userId?: string,
    private readonly customDb?: ReturnType<typeof getTenantPrisma>
  ) {}

  private get db() {
    return this.customDb ?? getTenantPrisma(this.tenantId, this.userId);
  }

  async findById(id: string): Promise<Notification | null> {
    return this.db.notification.findUnique({ where: { id } });
  }

  async findByUserPaginated(userId: string, skip: number, take: number): Promise<NotificationPageResult> {
    const [notifications, total] = await Promise.all([
      this.db.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      this.db.notification.count({
        where: { userId },
      }),
    ]);

    return { notifications, total };
  }

  async countUnreadByUser(userId: string): Promise<number> {
    return this.db.notification.count({
      where: { userId, isRead: false },
    });
  }

  async create(data: Prisma.NotificationUncheckedCreateInput): Promise<Notification> {
    return this.db.notification.create({ data });
  }

  async markAsRead(id: string, userId: string): Promise<Prisma.BatchPayload> {
    return this.db.notification.updateMany({
      where: { id, userId },
      data: { isRead: true },
    });
  }

  async markAllAsRead(userId: string): Promise<Prisma.BatchPayload> {
    return this.db.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
  }

  async deleteOwned(id: string, userId: string): Promise<Notification> {
    return this.db.notification.delete({
      where: { id, userId },
    });
  }
}
