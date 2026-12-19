import type { Notification, Prisma } from '@prisma/client';

export interface NotificationPageResult {
  notifications: Notification[];
  total: number;
}

export interface INotificationRepository {
  findById(id: string): Promise<Notification | null>;
  findByUserPaginated(userId: string, skip: number, take: number): Promise<NotificationPageResult>;
  countUnreadByUser(userId: string): Promise<number>;
  create(data: Prisma.NotificationUncheckedCreateInput): Promise<Notification>;
  markAsRead(id: string, userId: string): Promise<Prisma.BatchPayload>;
  markAllAsRead(userId: string): Promise<Prisma.BatchPayload>;
  deleteOwned(id: string, userId: string): Promise<Notification>;
}
