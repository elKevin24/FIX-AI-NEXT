import 'server-only';

import { getTenantPrisma } from '@/lib/tenant-prisma';

export type NotificationType = 'INFO' | 'WARNING' | 'SUCCESS' | 'ERROR';

export interface CreateNotificationParams {
    userId: string;
    tenantId: string;
    type: NotificationType;
    title: string;
    message: string;
    link?: string;
}

export async function createNotification(params: CreateNotificationParams) {
    try {
        // Internal server call, assuming params are trusted or pre-validated by callers
        const db = getTenantPrisma(params.tenantId, params.userId);
        await db.notification.create({
            data: {
                userId: params.userId,
                tenantId: params.tenantId,
                type: params.type,
                title: params.title,
                message: params.message,
                link: params.link,
            },
        });
    } catch (error) {
        console.error('Failed to create notification', error);
    }
}

export async function getUnreadNotifications(userId: string, tenantId: string) {
    try {
        const db = getTenantPrisma(tenantId, userId);
        return await db.notification.findMany({
            where: {
                userId,
                isRead: false,
            },
            orderBy: {
                createdAt: 'desc',
            },
            take: 10,
        });
    } catch (error) {
        console.error('Failed to get notifications', error);
        return [];
    }
}

export async function markNotificationAsRead(notificationId: string, userId: string, tenantId: string) {
    try {
        const db = getTenantPrisma(tenantId, userId);
        await db.notification.update({
            where: {
                id: notificationId,
                userId: userId, // Ensure ownership
            },
            data: {
                isRead: true,
            },
        });
    } catch (error) {
        console.error('Failed to mark notification as read', error);
    }
}

export async function markAllNotificationsAsRead(userId: string, tenantId: string) {
    try {
        const db = getTenantPrisma(tenantId, userId);
        await db.notification.updateMany({
            where: {
                userId,
                isRead: false,
            },
            data: {
                isRead: true,
            },
        });
    } catch (error) {
        console.error('Failed to mark all notifications as read', error);
    }
}
