import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getAllMyNotifications } from './notifications';
import { createNotification } from './notification-service';import {
    getMyNotifications,
    getAllMyNotifications,
    markMyNotificationAsRead,
    markAllMyNotificationsAsRead,
    deleteMyNotification,
} from './notifications';
import {
    createNotification,
    getUnreadNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
} from './notification-service';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { revalidatePath } from 'next/cache';
import { ZodError } from 'zod';

// Mock dependencies
vi.mock('@/auth', () => ({ auth: vi.fn() }));
vi.mock('@/lib/tenant-prisma', () => ({ getTenantPrisma: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

describe('notifications & notification-service (#93)', () => {
    const mockDb = {
        notification: {
            findMany: vi.fn(),
            count: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
            delete: vi.fn(),
            updateMany: vi.fn(),
        },
    };

    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(getTenantPrisma).mockReturnValue(mockDb as unknown as ReturnType<typeof getTenantPrisma>);

        mockDb.notification.findMany.mockResolvedValue([]);
        mockDb.notification.count.mockResolvedValue(0);
    });

    it('getAllMyNotifications lanza ZodError si los parametros de paginación son inválidos', async () => {
        vi.mocked(auth).mockResolvedValue({
            user: { id: 'user-1', tenantId: 'tenant-1', role: 'ADMIN' },
        } as never);

        await expect(getAllMyNotifications(-1, 20)).rejects.toThrow(ZodError);
        await expect(getAllMyNotifications(1, 500)).rejects.toThrow(ZodError);
    });

    it('getAllMyNotifications llama a la BD con los límites correctos', async () => {
        vi.mocked(auth).mockResolvedValue({
            user: { id: 'user-1', tenantId: 'tenant-1', role: 'ADMIN' },
        } as never);

        await getAllMyNotifications(2, 10);

        expect(mockDb.notification.findMany).toHaveBeenCalledWith({
            where: { userId: 'user-1' },
            orderBy: { createdAt: 'desc' },
            take: 10,
            skip: 10,
        });
    });

    describe('unauthenticated *MyNotification* Server Actions return safely', () => {
        beforeEach(() => {
            vi.mocked(auth).mockResolvedValue(null as never);
        });

        it('getMyNotifications returns [] without querying DB', async () => {
            const res = await getMyNotifications();
            expect(res).toEqual([]);
            expect(getTenantPrisma).not.toHaveBeenCalled();
        });

        it('getAllMyNotifications returns empty result without querying DB', async () => {
            const res = await getAllMyNotifications();
            expect(res).toEqual({ notifications: [], total: 0, totalPages: 0 });
            expect(getTenantPrisma).not.toHaveBeenCalled();
        });

        it('markMyNotificationAsRead returns early without querying DB', async () => {
            await expect(
                markMyNotificationAsRead('11111111-1111-4111-8111-111111111111')
            ).resolves.toBeUndefined();
            expect(getTenantPrisma).not.toHaveBeenCalled();
            expect(revalidatePath).not.toHaveBeenCalled();
        });

        it('markAllMyNotificationsAsRead returns early without querying DB', async () => {
            await expect(markAllMyNotificationsAsRead()).resolves.toBeUndefined();
            expect(getTenantPrisma).not.toHaveBeenCalled();
            expect(revalidatePath).not.toHaveBeenCalled();
        });

        it('deleteMyNotification returns early without querying DB', async () => {
            await expect(
                deleteMyNotification('11111111-1111-4111-8111-111111111111')
            ).resolves.toBeUndefined();
            expect(getTenantPrisma).not.toHaveBeenCalled();
            expect(revalidatePath).not.toHaveBeenCalled();
        });
    });

    describe('notification-service (server-only helpers)', () => {
        it('createNotification inyecta el tenant correctamente a través de getTenantPrisma', async () => {
            await createNotification({
                userId: 'user-2',
                tenantId: 'tenant-x',
                type: 'INFO',
                title: 'Test',
                message: 'Message',
            });

            expect(getTenantPrisma).toHaveBeenCalledWith('tenant-x', 'user-2');
            expect(mockDb.notification.create).toHaveBeenCalledWith({
                data: {
                    userId: 'user-2',
                    tenantId: 'tenant-x',
                    type: 'INFO',
                    title: 'Test',
                    message: 'Message',
                    link: undefined,
                },
            });
        });

        it('getUnreadNotifications queries unread notifications scoped by tenantId and userId', async () => {
            const items = [{ id: 'n-1', isRead: false }];
            mockDb.notification.findMany.mockResolvedValueOnce(items);

            const res = await getUnreadNotifications('user-2', 'tenant-x');

            expect(getTenantPrisma).toHaveBeenCalledWith('tenant-x', 'user-2');
            expect(mockDb.notification.findMany).toHaveBeenCalledWith({
                where: { userId: 'user-2', isRead: false },
                orderBy: { createdAt: 'desc' },
                take: 10,
            });
            expect(res).toEqual(items);
        });

        it('markNotificationAsRead updates ownership-scoped notification', async () => {
            await markNotificationAsRead('notif-1', 'user-2', 'tenant-x');

            expect(getTenantPrisma).toHaveBeenCalledWith('tenant-x', 'user-2');
            expect(mockDb.notification.update).toHaveBeenCalledWith({
                where: { id: 'notif-1', userId: 'user-2' },
                data: { isRead: true },
            });
        });

        it('markAllNotificationsAsRead marks all unread notifications for user', async () => {
            await markAllNotificationsAsRead('user-2', 'tenant-x');

            expect(getTenantPrisma).toHaveBeenCalledWith('tenant-x', 'user-2');
            expect(mockDb.notification.updateMany).toHaveBeenCalledWith({
                where: { userId: 'user-2', isRead: false },
                data: { isRead: true },
            });
        });
    });
});
