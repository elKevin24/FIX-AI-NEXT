import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { notifyTicketStatusChange, notifyTechnicianAssigned } from '@/lib/ticket-notifications';
import { ValidationError } from '@/lib/errors';
import { UpdateTicketUseCase } from './UpdateTicketUseCase';

vi.mock('@/lib/tenant-prisma');
vi.mock('@/lib/ticket-notifications');

const getTenantPrismaMock = vi.mocked(getTenantPrisma);
const notifyTicketStatusChangeMock = vi.mocked(notifyTicketStatusChange);
const notifyTechnicianAssignedMock = vi.mocked(notifyTechnicianAssigned);

const EXISTING_TICKET = {
  id: 'ticket-1',
  ticketNumber: 'TK-0001',
  title: 'Laptop no enciende',
  status: 'OPEN',
  tenantId: 'tenant-1',
  customerId: 'customer-1',
  assignedToId: null as string | null,
  partsUsed: [],
  customer: { id: 'customer-1', name: 'Carlos', email: 'carlos@test.com' },
  assignedTo: null,
  deviceType: 'Laptop',
  deviceModel: 'XPS',
};

describe('UpdateTicketUseCase (#95)', () => {
  const mockTx = {
    user: { findFirst: vi.fn() },
    technicianUnavailability: { findFirst: vi.fn() },
    partUsage: { delete: vi.fn() },
    ticket: { update: vi.fn() },
    auditLog: { create: vi.fn() },
  };

  const mockDb = {
    ticket: { findUnique: vi.fn() },
    $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    getTenantPrismaMock.mockReturnValue(mockDb as unknown as ReturnType<typeof getTenantPrisma>);
    mockDb.ticket.findUnique.mockResolvedValue({ ...EXISTING_TICKET });
    mockTx.user.findFirst.mockResolvedValue({ id: 'tech-1' });
    mockTx.technicianUnavailability.findFirst.mockResolvedValue(null);
    mockTx.ticket.update.mockResolvedValue({});
    mockTx.auditLog.create.mockResolvedValue({});
  });

  it('rejects cross-tenant assignedToId with ValidationError and does not update or notify', async () => {
    mockTx.user.findFirst.mockResolvedValueOnce(null);

    await expect(
      UpdateTicketUseCase.execute({
        validatedData: {
          ticketId: 'ticket-1',
          assignedToId: 'foreign-tech-1',
        },
        tenantId: 'tenant-1',
        userId: 'admin-1',
        userName: 'Admin',
      })
    ).rejects.toBeInstanceOf(ValidationError);

    expect(mockTx.user.findFirst).toHaveBeenCalledWith({
      where: { id: 'foreign-tech-1', tenantId: 'tenant-1' },
      select: { id: true },
    });
    expect(mockTx.technicianUnavailability.findFirst).not.toHaveBeenCalled();
    expect(mockTx.ticket.update).not.toHaveBeenCalled();
    expect(mockTx.auditLog.create).not.toHaveBeenCalled();
    expect(notifyTicketStatusChangeMock).not.toHaveBeenCalled();
    expect(notifyTechnicianAssignedMock).not.toHaveBeenCalled();
  });

  it('scopes technicianUnavailability.findFirst by user.tenantId and rejects when unavailable', async () => {
    mockTx.technicianUnavailability.findFirst.mockResolvedValueOnce({
      id: 'unavail-1',
      reason: 'ON_VACATION',
    });

    await expect(
      UpdateTicketUseCase.execute({
        validatedData: {
          ticketId: 'ticket-1',
          assignedToId: 'tech-1',
        },
        tenantId: 'tenant-1',
        userId: 'admin-1',
        userName: 'Admin',
      })
    ).rejects.toBeInstanceOf(ValidationError);

    expect(mockTx.technicianUnavailability.findFirst).toHaveBeenCalledWith({
      where: {
        userId: 'tech-1',
        user: { tenantId: 'tenant-1' },
        startDate: { lte: expect.any(Date) },
        endDate: { gte: expect.any(Date) },
        isActive: true,
      },
    });
    expect(mockTx.ticket.update).not.toHaveBeenCalled();
    expect(notifyTechnicianAssignedMock).not.toHaveBeenCalled();
  });

  it('assigns technician within the same tenant and notifies assignee', async () => {
    mockDb.ticket.findUnique
      .mockResolvedValueOnce({ ...EXISTING_TICKET })
      .mockResolvedValueOnce({
        ...EXISTING_TICKET,
        assignedToId: 'tech-1',
        assignedTo: { id: 'tech-1', name: 'Tech One', email: 'tech@test.com' },
      });

    const result = await UpdateTicketUseCase.execute({
      validatedData: {
        ticketId: 'ticket-1',
        assignedToId: 'tech-1',
      },
      tenantId: 'tenant-1',
      userId: 'admin-1',
      userName: 'Admin',
    });

    expect(result).toBe(true);
    expect(mockTx.user.findFirst).toHaveBeenCalledWith({
      where: { id: 'tech-1', tenantId: 'tenant-1' },
      select: { id: true },
    });
    expect(mockTx.technicianUnavailability.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: 'tech-1',
          user: { tenantId: 'tenant-1' },
        }),
      })
    );
    expect(mockTx.ticket.update).toHaveBeenCalledWith({
      where: { id: 'ticket-1', tenantId: 'tenant-1' },
      data: expect.objectContaining({
        assignedToId: 'tech-1',
        updatedById: 'admin-1',
      }),
    });
    expect(notifyTechnicianAssignedMock).toHaveBeenCalledTimes(1);
  });
});
