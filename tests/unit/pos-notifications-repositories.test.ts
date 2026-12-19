import { describe, expect, it, vi } from 'vitest';
import {
  PrismaCreditNoteRepository,
  PrismaNotificationRepository,
  PrismaPOSQuotationRepository,
  PrismaPOSSaleRepository,
} from '@/lib/repositories';
import type { getTenantPrisma } from '@/lib/tenant-prisma';

type TenantDb = ReturnType<typeof getTenantPrisma>;

describe('POS, Quotation, CreditNote and Notification Prisma Repositories', () => {
  const tenantId = '11111111-1111-4111-8111-111111111111';
  const userId = '22222222-2222-4222-8222-222222222222';

  it('PrismaPOSSaleRepository delegates queries and mutations to customDb.pOSSale', async () => {
    const customDb = {
      pOSSale: {
        findUnique: vi.fn().mockResolvedValue({ id: 'sale-1' }),
        findFirst: vi.fn().mockResolvedValue({ id: 'sale-1' }),
        findMany: vi.fn().mockResolvedValue([{ id: 'sale-1' }]),
        count: vi.fn().mockResolvedValue(1),
        create: vi.fn().mockResolvedValue({ id: 'sale-1' }),
        update: vi.fn().mockResolvedValue({ id: 'sale-1', status: 'VOIDED' }),
      },
    } as unknown as TenantDb;

    const repo = new PrismaPOSSaleRepository(tenantId, userId, customDb);

    await expect(repo.findById('sale-1')).resolves.toEqual({ id: 'sale-1' });
    await repo.findByIdWithRelations('sale-1');
    expect(customDb.pOSSale.findUnique).toHaveBeenLastCalledWith({
      where: { id: 'sale-1' },
      include: { items: true, payments: true },
    });
    await expect(repo.count()).resolves.toBe(1);
    await expect(repo.update('sale-1', { status: 'VOIDED' })).resolves.toEqual({
      id: 'sale-1',
      status: 'VOIDED',
    });
  });

  it('PrismaPOSQuotationRepository delegates findByIdWithItems, create, update, and delete', async () => {
    const customDb = {
      pOSQuotation: {
        findUnique: vi.fn().mockResolvedValue({ id: 'q-1', items: [] }),
        findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn().mockResolvedValue({ id: 'q-1' }),
        update: vi.fn().mockResolvedValue({ id: 'q-1', status: 'SENT' }),
        delete: vi.fn().mockResolvedValue({ id: 'q-1' }),
      },
    } as unknown as TenantDb;

    const repo = new PrismaPOSQuotationRepository(tenantId, userId, customDb);

    await expect(repo.findByIdWithItems('q-1')).resolves.toEqual({ id: 'q-1', items: [] });
    expect(customDb.pOSQuotation.findUnique).toHaveBeenCalledWith({
      where: { id: 'q-1' },
      include: { items: true },
    });
    await expect(repo.update('q-1', { status: 'SENT' })).resolves.toEqual({
      id: 'q-1',
      status: 'SENT',
    });
    await expect(repo.delete('q-1')).resolves.toEqual({ id: 'q-1' });
  });

  it('PrismaCreditNoteRepository delegates findByIdWithItems, count, and update', async () => {
    const customDb = {
      creditNote: {
        findUnique: vi.fn().mockResolvedValue({ id: 'cn-1', items: [] }),
        findFirst: vi.fn().mockResolvedValue({ id: 'cn-1' }),
        findMany: vi.fn().mockResolvedValue([{ id: 'cn-1' }]),
        count: vi.fn().mockResolvedValue(2),
        create: vi.fn().mockResolvedValue({ id: 'cn-1' }),
        update: vi.fn().mockResolvedValue({ id: 'cn-1', status: 'PROCESSED' }),
      },
    } as unknown as TenantDb;

    const repo = new PrismaCreditNoteRepository(tenantId, userId, customDb);

    await expect(repo.findByIdWithItems('cn-1')).resolves.toEqual({ id: 'cn-1', items: [] });
    await expect(repo.count({ where: { status: 'PENDING' } })).resolves.toBe(2);
    await expect(repo.update('cn-1', { status: 'PROCESSED' })).resolves.toEqual({
      id: 'cn-1',
      status: 'PROCESSED',
    });
  });

  it('PrismaNotificationRepository handles pagination, unread count, read flags, and owned deletion', async () => {
    const customDb = {
      notification: {
        findUnique: vi.fn().mockResolvedValue({ id: 'n-1' }),
        findMany: vi.fn().mockResolvedValue([{ id: 'n-1' }]),
        count: vi.fn().mockResolvedValueOnce(12).mockResolvedValueOnce(3),
        create: vi.fn().mockResolvedValue({ id: 'n-2' }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        delete: vi.fn().mockResolvedValue({ id: 'n-1' }),
      },
    } as unknown as TenantDb;

    const repo = new PrismaNotificationRepository(tenantId, userId, customDb);

    const page = await repo.findByUserPaginated(userId, 10, 5);
    expect(page).toEqual({ notifications: [{ id: 'n-1' }], total: 12 });
    expect(customDb.notification.findMany).toHaveBeenCalledWith({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 5,
      skip: 10,
    });

    await expect(repo.countUnreadByUser(userId)).resolves.toBe(3);
    await repo.markAsRead('n-1', userId);
    expect(customDb.notification.updateMany).toHaveBeenCalledWith({
      where: { id: 'n-1', userId },
      data: { isRead: true },
    });

    await repo.markAllAsRead(userId);
    expect(customDb.notification.updateMany).toHaveBeenLastCalledWith({
      where: { userId, isRead: false },
      data: { isRead: true },
    });

    await repo.deleteOwned('n-1', userId);
    expect(customDb.notification.delete).toHaveBeenCalledWith({
      where: { id: 'n-1', userId },
    });
  });
});
