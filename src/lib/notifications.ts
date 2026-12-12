'use server';

import { revalidatePath } from 'next/cache';
import { auth } from '@/auth';
import { NotificationFilterSchema, NotificationIdSchema } from '@/lib/schemas';
import {
  getUnreadNotificationsForUser,
  markNotificationAsReadForUser,
  markAllNotificationsAsReadForUser,
  type NotificationType,
} from '@/lib/notification-service';
import {
  DeleteMyNotificationUseCase,
  GetMyNotificationsPageUseCase,
} from '@/use-cases/notifications/NotificationUseCases';

export type { NotificationType };

export async function getMyNotifications() {
  const session = await auth();
  if (!session?.user?.id || !session?.user?.tenantId) {
    return [];
  }
  return getUnreadNotificationsForUser(session.user.id, session.user.tenantId);
}

export async function getAllMyNotifications(page = 1, limit = 20) {
  const session = await auth();
  if (!session?.user?.id || !session?.user?.tenantId) {
    return { notifications: [], total: 0, totalPages: 0 };
  }

  const parsed = NotificationFilterSchema.parse({ page, limit });

  try {
    return await GetMyNotificationsPageUseCase.execute(
      session.user.id,
      session.user.tenantId,
      parsed.page,
      parsed.limit
    );
  } catch (error) {
    console.error('Failed to get all notifications', error);
    return { notifications: [], total: 0, totalPages: 0 };
  }
}

export async function markMyNotificationAsRead(id: string) {
  const session = await auth();
  if (!session?.user?.id || !session?.user?.tenantId) return;

  const parsed = NotificationIdSchema.parse({ id });
  try {
    await markNotificationAsReadForUser(parsed.id, session.user.id, session.user.tenantId);
    revalidatePath('/dashboard');
    revalidatePath('/dashboard/notifications');
  } catch (error) {
    console.error('Failed to mark notification as read', error);
  }
}

export async function markAllMyNotificationsAsRead() {
  const session = await auth();
  if (!session?.user?.id || !session?.user?.tenantId) return;

  try {
    await markAllNotificationsAsReadForUser(session.user.id, session.user.tenantId);
    revalidatePath('/dashboard');
    revalidatePath('/dashboard/notifications');
  } catch (error) {
    console.error('Failed to mark all notifications as read', error);
  }
}

export async function deleteMyNotification(id: string) {
  const session = await auth();
  if (!session?.user?.id || !session?.user?.tenantId) return;

  const parsed = NotificationIdSchema.parse({ id });

  try {
    await DeleteMyNotificationUseCase.execute(parsed.id, session.user.id, session.user.tenantId);
    revalidatePath('/dashboard');
    revalidatePath('/dashboard/notifications');
  } catch (error) {
    console.error('Failed to delete notification', error);
  }
}
