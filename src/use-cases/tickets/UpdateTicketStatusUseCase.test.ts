import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { createNotification } from '@/lib/notification-service';
import { notifyTicketStatusChange } from '@/lib/ticket-notifications';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { AuthorizationError } from '@/lib/auth-utils';
import { UpdateTicketStatusUseCase, type UpdateTicketStatusDependencies } from './UpdateTicketStatusUseCase';
import { SAFE_USER_SELECT } from '@/lib/prisma-selects';

vi.mock('@/lib/tenant-prisma');
vi.mock('@/lib/notification-service');
vi.mock('@/lib/ticket-notifications');

const getTenantPrismaMock = vi.mocked(getTenantPrisma);
const notifyTicketStatusChangeMock = vi.mocked(notifyTicketStatusChange);
const createNotificationMock = vi.mocked(createNotification);

const TICKET = {
  id: 'ticket-1',
  ticketNumber: 'TK-0001',
  publicAccessToken: 'pub-tok-status-1',
  title: 'Pantalla rota',
  status: 'OPEN' as string,
  tenantId: 'tenant-1',
  customerId: 'customer-1',
  assignedToId: null as string | null,
  partsUsed: [] as Array<{ id: string; ticketId: string }>,
  customer: { id: 'customer-1' },
  assignedTo: null as { id: string } | null,
  deviceType: 'PC',
  deviceModel: 'HP',
};

function makeEnv({ ticket = { ...TICKET } }: { ticket?: any } = {}) {
  const tx = {
    partUsage: { delete: vi.fn().mockResolvedValue({}) },
    ticket: { update: vi.fn().mockResolvedValue({}) },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
    ticketNote: { create: vi.fn().mockResolvedValue({}) },
  };
  const db = {
    ticket: { findUnique: vi.fn().mockResolvedValue(ticket) },
    $transaction: vi.fn(async (cb: (t: typeof tx) => Promise<unknown>) => cb(tx)),
  };
  getTenantPrismaMock.mockReturnValue(db as any);
  return { db, tx };
}

const BASE_PARAMS = {
  ticketId: 'ticket-1',
  tenantId: 'tenant-1',
  userId: 'user-1',
  userRole: 'ADMIN' as const,
};

describe('UpdateTicketStatusUseCase', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getTenantPrismaMock.mockReset();
  });

  it('lanza NotFoundError si el ticket no existe y no abre transacción', async () => {
    const { db } = makeEnv({ ticket: null });

    await expect(
      UpdateTicketStatusUseCase.execute({ ...BASE_PARAMS, status: 'RESOLVED' as any }),
    ).rejects.toBeInstanceOf(NotFoundError);

    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('lanza ValidationError al cancelar sin motivo de al menos 10 caracteres', async () => {
    const { db } = makeEnv();

    await expect(
      UpdateTicketStatusUseCase.execute({ ...BASE_PARAMS, status: 'CANCELLED' as any }),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      UpdateTicketStatusUseCase.execute({ ...BASE_PARAMS, status: 'CANCELLED' as any, note: 'corto' }),
    ).rejects.toBeInstanceOf(ValidationError);

    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('cancela: borra partUsages, guarda motivo, nota interna y audit log', async () => {
    const { tx } = makeEnv({
      ticket: { ...TICKET, partsUsed: [{ id: 'pu-1', ticketId: 'ticket-1' }] },
    });
    const note = 'Cliente desistió de la reparación';

    const result = await UpdateTicketStatusUseCase.execute({
      ...BASE_PARAMS,
      status: 'CANCELLED' as any,
      note,
    });

    expect(result).toBe(true);
    expect(tx.partUsage.delete).toHaveBeenCalledWith({
      where: { id: 'pu-1', ticketId: 'ticket-1' },
    });
    expect(tx.ticket.update).toHaveBeenCalledWith({
      where: { id: 'ticket-1', tenantId: 'tenant-1' },
      data: expect.objectContaining({
        status: 'CANCELLED',
        updatedById: 'user-1',
        cancellationReason: note,
      }),
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'TICKET_STATUS_CHANGED',
        details: expect.stringContaining('"newStatus":"CANCELLED"'),
      }),
    });
    expect(tx.ticketNote.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ content: note, authorId: 'user-1', isInternal: true }),
    });
    expect(notifyTicketStatusChangeMock).toHaveBeenCalled();
  });

  it('bloquea transiciones no permitidas por la máquina de estados', async () => {
    const { db } = makeEnv({ ticket: { ...TICKET, status: 'CLOSED' } });

    await expect(
      UpdateTicketStatusUseCase.execute({
        ...BASE_PARAMS,
        status: 'WAITING_FOR_PARTS' as any,
      })
    ).rejects.toThrow('Transición no permitida');

    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('cambia a RESOLVED desde IN_PROGRESS sin borrar repuestos y notifica el cambio', async () => {
    const { tx } = makeEnv({ ticket: { ...TICKET, status: 'IN_PROGRESS' } });

    const result = await UpdateTicketStatusUseCase.execute({
      ...BASE_PARAMS,
      status: 'RESOLVED' as any,
    });

    expect(result).toBe(true);
    expect(tx.partUsage.delete).not.toHaveBeenCalled();
    expect(tx.ticket.update).toHaveBeenCalledWith({
      where: { id: 'ticket-1', tenantId: 'tenant-1' },
      data: expect.objectContaining({ status: 'RESOLVED', updatedById: 'user-1' }),
    });
    expect(tx.ticketNote.create).not.toHaveBeenCalled();
    expect(notifyTicketStatusChangeMock).toHaveBeenCalled();
  });

  it('no notifica si el estado no cambia', async () => {
    const { tx } = makeEnv({ ticket: { ...TICKET, status: 'RESOLVED' } });

    await UpdateTicketStatusUseCase.execute({
      ...BASE_PARAMS,
      status: 'RESOLVED' as any,
    });

    expect(tx.ticket.update).toHaveBeenCalled();
    expect(notifyTicketStatusChangeMock).not.toHaveBeenCalled();
  });

  it('notifica al técnico asignado cuando es distinto del actor', async () => {
    makeEnv({ ticket: { ...TICKET, assignedToId: 'tech-1' } });

    await UpdateTicketStatusUseCase.execute({ ...BASE_PARAMS, status: 'IN_PROGRESS' as any });

    expect(createNotificationMock).toHaveBeenCalledWith({
      userId: 'tech-1',
      tenantId: 'tenant-1',
      type: 'INFO',
      title: 'Estado del Ticket Actualizado',
      message: expect.stringContaining('#TK-0001'),
      link: expect.stringContaining('/dashboard/tickets/ticket-1'),
    });
  });

  it('permite inyectar db, statusNotifier y techNotifier via DI sin depender de mocks globales', async () => {
    const customDb = {
      ticket: { findUnique: vi.fn().mockResolvedValue({ ...TICKET, assignedToId: 'tech-99' }) },
      $transaction: vi.fn(async (cb: any) => cb({
        ticket: { update: vi.fn().mockResolvedValue({}) },
        auditLog: { create: vi.fn().mockResolvedValue({}) },
      })),
    };
    const customStatusNotifier = vi.fn().mockResolvedValue(undefined);
    const customTechNotifier = vi.fn().mockResolvedValue(undefined);

    const result = await UpdateTicketStatusUseCase.execute(
      { ...BASE_PARAMS, status: 'IN_PROGRESS' as any },
      {
        db: customDb as unknown as UpdateTicketStatusDependencies['db'],
        statusNotifier: customStatusNotifier as any,
        techNotifier: customTechNotifier as any,
      }
    );

    expect(result).toBe(true);
    expect(customDb.ticket.findUnique).toHaveBeenCalledWith({
      where: { id: 'ticket-1' },
      include: { partsUsed: true, customer: true, assignedTo: { select: SAFE_USER_SELECT } },
    });
    expect(customStatusNotifier).toHaveBeenCalled();
    expect(customTechNotifier).toHaveBeenCalledWith(expect.objectContaining({
      userId: 'tech-99',
    }));
  });

  it('bloquea a TECHNICIAN transicionar a CLOSED, CANCELLED o DELETED (#98)', async () => {
    const { db } = makeEnv({ ticket: { ...TICKET, status: 'RESOLVED', assignedToId: 'user-1' } });

    await expect(
      UpdateTicketStatusUseCase.execute({
        ...BASE_PARAMS,
        userRole: 'TECHNICIAN',
        status: 'CLOSED' as any,
      })
    ).rejects.toBeInstanceOf(AuthorizationError);

    makeEnv({ ticket: { ...TICKET, status: 'OPEN', assignedToId: 'user-1' } });
    await expect(
      UpdateTicketStatusUseCase.execute({
        ...BASE_PARAMS,
        userRole: 'TECHNICIAN',
        status: 'CANCELLED' as any,
        note: 'Motivo suficientemente largo',
      })
    ).rejects.toBeInstanceOf(AuthorizationError);

    await expect(
      UpdateTicketStatusUseCase.execute({
        ...BASE_PARAMS,
        userRole: 'TECHNICIAN',
        status: 'DELETED' as any,
        note: 'Motivo suficientemente largo',
      })
    ).rejects.toBeInstanceOf(AuthorizationError);

    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('omite nota interna y reenvía publicAccessToken al notificar cambio de estado (#100)', async () => {
    makeEnv({ ticket: { ...TICKET, status: 'IN_PROGRESS' } });

    await UpdateTicketStatusUseCase.execute({
      ...BASE_PARAMS,
      status: 'RESOLVED' as any,
      note: 'Diagnóstico interno confidencial',
    });

    expect(notifyTicketStatusChangeMock).toHaveBeenCalledWith(
      expect.objectContaining({ publicAccessToken: 'pub-tok-status-1' }),
      expect.objectContaining({
        oldStatus: 'IN_PROGRESS',
        newStatus: 'RESOLVED',
        note: undefined,
        isInternal: true,
      })
    );
  });

  it('bloquea a TECHNICIAN B cambiar el estado de un ticket asignado a TECHNICIAN A o sin asignar (#98 IDOR)', async () => {
    const { db } = makeEnv({ ticket: { ...TICKET, status: 'IN_PROGRESS', assignedToId: 'tech-a' } });

    await expect(
      UpdateTicketStatusUseCase.execute({
        ...BASE_PARAMS,
        userId: 'tech-b',
        userRole: 'TECHNICIAN',
        status: 'RESOLVED' as any,
      })
    ).rejects.toBeInstanceOf(AuthorizationError);

    makeEnv({ ticket: { ...TICKET, status: 'OPEN', assignedToId: null } });
    await expect(
      UpdateTicketStatusUseCase.execute({
        ...BASE_PARAMS,
        userId: 'tech-b',
        userRole: 'TECHNICIAN',
        status: 'IN_PROGRESS' as any,
      })
    ).rejects.toBeInstanceOf(AuthorizationError);

    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('permite a TECHNICIAN cambiar el estado de su propio ticket asignado (#98)', async () => {
    const { tx } = makeEnv({ ticket: { ...TICKET, status: 'OPEN', assignedToId: 'tech-a' } });

    const result = await UpdateTicketStatusUseCase.execute({
      ...BASE_PARAMS,
      userId: 'tech-a',
      userRole: 'TECHNICIAN',
      status: 'IN_PROGRESS' as any,
    });

    expect(result).toBe(true);
    expect(tx.ticket.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ticket-1', tenantId: 'tenant-1' },
        data: expect.objectContaining({ status: 'IN_PROGRESS' }),
      })
    );
  });
});