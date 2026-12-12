import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  DeleteMyNotificationUseCase,
  GetMyNotificationsPageUseCase,
} from './NotificationUseCases';

describe('NotificationUseCases', () => {
  const mockDb: any = {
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

      const result = await GetMyNotificationsPageUseCase.execute('user-1', 'tenant-1', 2, 20, mockDb);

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
  });

  describe('DeleteMyNotificationUseCase', () => {
    it('deletes only the notification owned by the user', async () => {
      mockDb.notification.delete.mockResolvedValueOnce({ id: 'notification-1' });

      await DeleteMyNotificationUseCase.execute('notification-1', 'user-1', 'tenant-1', mockDb);

      expect(mockDb.notification.delete).toHaveBeenCalledWith({
        where: { id: 'notification-1', userId: 'user-1' },
      });
    });
  });
});
