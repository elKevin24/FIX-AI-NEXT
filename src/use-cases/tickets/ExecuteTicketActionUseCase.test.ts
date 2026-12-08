import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ExecuteTicketActionUseCase,
  ExecuteTicketActionDependencies,
} from './ExecuteTicketActionUseCase';
import { UserRole } from '@prisma/client';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { AuthorizationError } from '@/lib/auth-utils';

describe('ExecuteTicketActionUseCase (Design Patterns: Strategy & State Machine Pipeline)', () => {
  const mockStatusNotifier = vi.fn().mockResolvedValue(undefined);
  const mockTechNotifier = vi.fn().mockResolvedValue(undefined);

  const baseTicket = {
    id: 'ticket-1',
    ticketNumber: 'TK-001',
    publicAccessToken: 'pub-tok-exec-1',
    title: 'Laptop display repair',
    status: 'OPEN',
    tenantId: 'tenant-1',
    customerId: 'cust-1',
    customer: { id: 'cust-1', name: 'Ana Gómez', email: 'ana@example.com' },
    assignedToId: null,
    assignedTo: null,
  };

  const mockTx = {
    ticket: {
      findUnique: vi.fn(),
      update: vi.fn().mockImplementation(({ data }) =>
        Promise.resolve({ ...baseTicket, ...data })
      ),
    },
    user: {
      findFirst: vi.fn(),
    },
    partUsage: {
      findMany: vi.fn().mockResolvedValue([]),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    part: {
      update: vi.fn().mockResolvedValue({}),
    },
    ticketNote: {
      create: vi.fn().mockResolvedValue({}),
    },
  };

  const mockDb = {
    ticket: {
      findUnique: vi.fn(),
    },
    $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)),
  };

  const baseParams = {
    ticketId: 'ticket-1',
    tenantId: 'tenant-1',
    userId: 'user-tech-1',
    userRole: 'TECHNICIAN' as UserRole,
    userName: 'Tech Mario',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rechaza con AuthorizationError si el rol no tiene permisos para la acción', async () => {
    await expect(
      ExecuteTicketActionUseCase.execute({
        ...baseParams,
        userRole: 'RECEPTIONIST' as UserRole,
        action: 'take', // Receptionists cannot take tickets
      })
    ).rejects.toBeInstanceOf(AuthorizationError);
  });

  it('lanza NotFoundError si el ticket no existe o pertenece a otro tenant', async () => {
    mockDb.ticket.findUnique.mockResolvedValueOnce(null);

    await expect(
      ExecuteTicketActionUseCase.execute(
        { ...baseParams, action: 'take' },
        { db: mockDb as unknown as ExecuteTicketActionDependencies['db'] }
      )
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('rechaza con ValidationError si la transición de estado es inválida según la máquina de estados', async () => {
    // Un ticket OPEN no puede pasar directamente a 'resolve' sin estar IN_PROGRESS
    mockDb.ticket.findUnique.mockResolvedValueOnce({
      ...baseTicket,
      assignedToId: 'user-tech-1',
    });

    await expect(
      ExecuteTicketActionUseCase.execute(
        { ...baseParams, action: 'resolve', note: 'Listo' },
        { db: mockDb as unknown as ExecuteTicketActionDependencies['db'] }
      )
    ).rejects.toThrow('Transición no permitida');
  });

  it('ejecuta acción "take" validando carga del técnico y moviendo a IN_PROGRESS', async () => {
    mockDb.ticket.findUnique.mockResolvedValueOnce(baseTicket);
    mockTx.ticket.findUnique.mockResolvedValueOnce({ assignedToId: null });
    mockTx.user.findFirst.mockResolvedValueOnce({
      id: 'user-tech-1',
      status: 'AVAILABLE',
      maxConcurrentTickets: 5,
      _count: { assignedTickets: 2 },
    });

    const result = await ExecuteTicketActionUseCase.execute(
      { ...baseParams, action: 'take' },
      {
        db: mockDb as unknown as ExecuteTicketActionDependencies['db'],
        statusNotifier: mockStatusNotifier,
        techNotifier: mockTechNotifier,
      }
    );

    expect(result.success).toBe(true);
    expect(mockTx.ticket.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ticket-1' },
        data: expect.objectContaining({
          status: 'IN_PROGRESS',
          assignedToId: 'user-tech-1',
        }),
      })
    );
    expect(mockStatusNotifier).toHaveBeenCalledWith(
      expect.objectContaining({ publicAccessToken: 'pub-tok-exec-1' }),
      expect.objectContaining({
        oldStatus: 'OPEN',
        newStatus: 'IN_PROGRESS',
        note: undefined,
        isInternal: true,
      })
    );
  });

  it('ejecuta acción "cancel" restaurando repuestos al inventario de forma atómica', async () => {
    const inProgressTicket = { ...baseTicket, status: 'IN_PROGRESS' };
    mockDb.ticket.findUnique.mockResolvedValueOnce(inProgressTicket);

    mockTx.partUsage.deleteMany.mockResolvedValueOnce({ count: 2 });

    const result = await ExecuteTicketActionUseCase.execute(
      {
        ...baseParams,
        userRole: 'ADMIN',
        action: 'cancel',
        cancellationReason: 'Cliente solicitó cancelar servicio',
      },
      {
        db: mockDb as unknown as ExecuteTicketActionDependencies['db'],
        statusNotifier: mockStatusNotifier,
      }
    );

    expect(result.success).toBe(true);
    // Verifies atomic inventory restoration via partUsage deletion (trigger handles approved stock)
    expect(mockTx.partUsage.deleteMany).toHaveBeenCalledWith({
      where: { ticketId: 'ticket-1' },
    });
    expect(mockTx.part.update).not.toHaveBeenCalled();
    expect(mockTx.ticket.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ticket-1' },
        data: expect.objectContaining({
          status: 'CANCELLED',
          cancellationReason: 'Cliente solicitó cancelar servicio',
          assignedToId: null,
        }),
      })
    );
  });

  it('rechaza acción "assign" con ValidationError cuando el técnico pertenece a otro tenant (#95)', async () => {
    mockDb.ticket.findUnique.mockResolvedValueOnce(baseTicket);
    mockTx.user.findFirst.mockResolvedValueOnce(null);

    await expect(
      ExecuteTicketActionUseCase.execute(
        {
          ...baseParams,
          userRole: 'ADMIN' as UserRole,
          action: 'assign',
          assignedToId: 'foreign-tech-1',
        },
        {
          db: mockDb as unknown as ExecuteTicketActionDependencies['db'],
          statusNotifier: mockStatusNotifier,
          techNotifier: mockTechNotifier,
        }
      )
    ).rejects.toBeInstanceOf(ValidationError);

    expect(mockTx.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'foreign-tech-1', tenantId: 'tenant-1' },
      })
    );
    expect(mockTx.ticket.update).not.toHaveBeenCalled();
    expect(mockStatusNotifier).not.toHaveBeenCalled();
    expect(mockTechNotifier).not.toHaveBeenCalled();
  });

  it('omite notas internas en acciones no públicas y envía nota pública en "deliver" (#100)', async () => {
    const inProgressTicket = { ...baseTicket, status: 'IN_PROGRESS', assignedToId: 'user-tech-1' };
    mockDb.ticket.findUnique.mockResolvedValueOnce(inProgressTicket);

    await ExecuteTicketActionUseCase.execute(
      {
        ...baseParams,
        action: 'resolve',
        note: 'Nota interna del técnico',
      },
      {
        db: mockDb as unknown as ExecuteTicketActionDependencies['db'],
        statusNotifier: mockStatusNotifier,
      }
    );

    expect(mockStatusNotifier).toHaveBeenCalledWith(
      expect.objectContaining({ publicAccessToken: 'pub-tok-exec-1' }),
      expect.objectContaining({
        oldStatus: 'IN_PROGRESS',
        newStatus: 'RESOLVED',
        note: undefined,
        isInternal: true,
      })
    );

    vi.clearAllMocks();
    const resolvedTicket = { ...baseTicket, status: 'RESOLVED' };
    mockDb.ticket.findUnique.mockResolvedValueOnce(resolvedTicket);

    await ExecuteTicketActionUseCase.execute(
      {
        ...baseParams,
        userRole: 'ADMIN',
        action: 'deliver',
        note: 'Equipo entregado con garantía',
      },
      {
        db: mockDb as unknown as ExecuteTicketActionDependencies['db'],
        statusNotifier: mockStatusNotifier,
      }
    );

    expect(mockStatusNotifier).toHaveBeenCalledWith(
      expect.objectContaining({ publicAccessToken: 'pub-tok-exec-1' }),
      expect.objectContaining({
        oldStatus: 'RESOLVED',
        newStatus: 'CLOSED',
        note: 'Equipo entregado con garantía',
        isInternal: false,
      })
    );
  });

  it('bloquea a TECHNICIAN B ejecutar acciones sobre ticket asignado a TECHNICIAN A o sin asignar (#98 IDOR)', async () => {
    const techATicket = { ...baseTicket, status: 'IN_PROGRESS', assignedToId: 'user-tech-1' };

    for (const action of ['start', 'wait_for_parts', 'resume', 'resolve'] as const) {
      mockDb.ticket.findUnique.mockResolvedValueOnce(techATicket);

      await expect(
        ExecuteTicketActionUseCase.execute(
          {
            ...baseParams,
            userId: 'user-tech-2',
            action,
            note: 'Intento no autorizado',
          },
          { db: mockDb as unknown as ExecuteTicketActionDependencies['db'] }
        )
      ).rejects.toBeInstanceOf(AuthorizationError);
    }

    // También bloquea acciones distintas a "take" sobre tickets sin asignar
    mockDb.ticket.findUnique.mockResolvedValueOnce({ ...baseTicket, status: 'IN_PROGRESS', assignedToId: null });
    await expect(
      ExecuteTicketActionUseCase.execute(
        {
          ...baseParams,
          userId: 'user-tech-2',
          action: 'resolve',
          note: 'Cierre sin haber tomado el ticket',
        },
        { db: mockDb as unknown as ExecuteTicketActionDependencies['db'] }
      )
    ).rejects.toBeInstanceOf(AuthorizationError);

    expect(mockDb.$transaction).not.toHaveBeenCalled();
    expect(mockTx.ticket.update).not.toHaveBeenCalled();
  });
});
