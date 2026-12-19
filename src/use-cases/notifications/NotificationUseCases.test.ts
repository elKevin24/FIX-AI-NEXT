import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Notification } from '@prisma/client';
import type { INotificationRepository } from '@/lib/repositories';
import {
  DeleteMyNotificationUseCase,
  GetMyNotificationsPageUseCase,
} from './NotificationUseCases';

describe('NotificationUseCases', () => {
  const mockDb = {
    notification: {
      findMany: vi.fn(),
      count: vi.fn(),
      delete: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GetMyNotificationsPageUseCase', () => {
    it('queries the notification page with limit/offset and computes total pages', async () => {
      mockDb.notification.findMany.mockResolvedValueOnce([{ id: 'notification-1' }]);
      mockDb.notification.count.mockResolvedValueOnce(45);

      const result = await GetMyNotificationsPageUseCase.execute(
        'user-1',
        'tenant-1',
        2,
        20,
        mockDb as unknown as Parameters<typeof GetMyNotificationsPageUseCase.execute>[4]
      );

      expect(mockDb.notification.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        orderBy: { createdAt: 'desc' },
        take: 20,
        skip: 20,
      });
      expect(mockDb.notification.count).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
      expect(result).toEqual({
        notifications: [{ id: 'notification-1' }],
        total: 45,
        totalPages: 3,
      });
    });

    it('delegates pagination to injected INotificationRepository', async () => {
      const repo: INotificationRepository = {
        findById: vi.fn(),
        findByUserPaginated: vi.fn().mockResolvedValueOnce({
          notifications: [{ id: 'notif-di' } as Notification],
          total: 21,
        }),
        countUnreadByUser: vi.fn(),
        create: vi.fn(),
        markAsRead: vi.fn(),
        markAllAsRead: vi.fn(),
        deleteOwned: vi.fn(),
      };

      const result = await GetMyNotificationsPageUseCase.execute(
        'user-1',
        'tenant-1',
        2,
        10,
        undefined,
        repo
      );

      expect(repo.findByUserPaginated).toHaveBeenCalledWith('user-1', 10, 10);
      expect(result.totalPages).toBe(3);
      expect(result.notifications).toEqual([{ id: 'notif-di' }]);
    });
  });

  describe('DeleteMyNotificationUseCase', () => {
    it('deletes only the notification owned by the user', async () => {
      mockDb.notification.delete.mockResolvedValueOnce({ id: 'notification-1' });

      await DeleteMyNotificationUseCase.execute(
        'notification-1',
        'user-1',
        'tenant-1',
        mockDb as unknown as Parameters<typeof DeleteMyNotificationUseCase.execute>[3]
      );

      expect(mockDb.notification.delete).toHaveBeenCalledWith({
        where: { id: 'notification-1', userId: 'user-1' },
      });
    });

    it('delegates deletion to injected INotificationRepository', async () => {
      const repo: INotificationRepository = {
        findById: vi.fn(),
        findByUserPaginated: vi.fn(),
        countUnreadByUser: vi.fn(),
        create: vi.fn(),
        markAsRead: vi.fn(),
        markAllAsRead: vi.fn(),
        deleteOwned: vi.fn().mockResolvedValueOnce({ id: 'notif-del' } as Notification),
      };

      const deleted = await DeleteMyNotificationUseCase.execute(
        'notif-del',
        'user-1',
        'tenant-1',
        undefined,
        repo
      );

      expect(repo.deleteOwned).toHaveBeenCalledWith('notif-del', 'user-1');
      expect(deleted).toEqual({ id: 'notif-del' });
    });
  });
});
