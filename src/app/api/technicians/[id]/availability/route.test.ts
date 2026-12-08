import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PATCH, POST } from './route';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { logAction } from '@/lib/audit-service';

vi.mock('@/auth');
vi.mock('@/lib/tenant-prisma');
vi.mock('@/lib/audit-service', () => ({
  logAction: vi.fn(),
}));
vi.mock('next/server', () => ({
  NextResponse: {
    json: vi.fn((data, init) => ({ data, init, status: init?.status || 200 })),
  },
}));

describe('Technician Availability API (/api/technicians/[id]/availability)', () => {
  const mockDb = {
    user: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    technicianUnavailability: {
      create: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getTenantPrisma).mockReturnValue(mockDb as unknown as ReturnType<typeof getTenantPrisma>);
  });

  const createReq = (body: unknown) =>
    ({
      json: async () => body,
    }) as unknown as Parameters<typeof PATCH>[0];

  describe('PATCH', () => {
    it('should deny MANAGER targeting ADMIN or SUPER_ADMIN with 403 (#98)', async () => {
      for (const targetRole of ['ADMIN', 'SUPER_ADMIN'] as const) {
        vi.clearAllMocks();
        vi.mocked(auth).mockResolvedValueOnce({
          user: { id: 'manager-1', tenantId: 'tenant-1', role: 'MANAGER' },
        } as never);
        vi.mocked(getTenantPrisma).mockReturnValue(mockDb as unknown as ReturnType<typeof getTenantPrisma>);
        mockDb.user.findFirst.mockResolvedValueOnce({
          id: 'target-1',
          role: targetRole,
          tenantId: 'tenant-1',
        });

        const res = await PATCH(createReq({ status: 'UNAVAILABLE' }), {
          params: Promise.resolve({ id: 'target-1' }),
        });

        expect(res.status).toBe(403);
        expect((res as unknown as { data: { error: string } }).data.error).toBe('Forbidden');
        expect(mockDb.user.update).not.toHaveBeenCalled();
        expect(logAction).not.toHaveBeenCalled();
      }
    });

    it('should deny ADMIN targeting SUPER_ADMIN with 403 (#98)', async () => {
      vi.mocked(auth).mockResolvedValueOnce({
        user: { id: 'admin-1', tenantId: 'tenant-1', role: 'ADMIN' },
      } as never);
      mockDb.user.findFirst.mockResolvedValueOnce({
        id: 'super-1',
        role: 'SUPER_ADMIN',
        tenantId: 'tenant-1',
      });

      const res = await PATCH(createReq({ status: 'UNAVAILABLE' }), {
        params: Promise.resolve({ id: 'super-1' }),
      });

      expect(res.status).toBe(403);
      expect(mockDb.user.update).not.toHaveBeenCalled();
    });

    it('should allow TECHNICIAN self-update of status and statusReason (#98)', async () => {
      vi.mocked(auth).mockResolvedValueOnce({
        user: { id: 'tech-1', tenantId: 'tenant-1', role: 'TECHNICIAN' },
      } as never);
      mockDb.user.findFirst.mockResolvedValueOnce({
        id: 'tech-1',
        role: 'TECHNICIAN',
        tenantId: 'tenant-1',
      });
      mockDb.user.update.mockResolvedValueOnce({
        id: 'tech-1',
        name: 'Tech One',
        status: 'UNAVAILABLE',
        maxConcurrentTickets: 5,
        statusReason: 'En capacitación',
        availableFrom: null,
        availableUntil: null,
      });

      const res = await PATCH(
        createReq({ status: 'UNAVAILABLE', statusReason: 'En capacitación' }),
        { params: Promise.resolve({ id: 'tech-1' }) }
      );

      expect(res.status).toBe(200);
      expect(mockDb.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'tech-1' },
          data: { status: 'UNAVAILABLE', statusReason: 'En capacitación' },
        })
      );
      expect(logAction).toHaveBeenCalledTimes(1);
    });

    it('should deny TECHNICIAN self-update of maxConcurrentTickets with 403 (#98)', async () => {
      vi.mocked(auth).mockResolvedValueOnce({
        user: { id: 'tech-1', tenantId: 'tenant-1', role: 'TECHNICIAN' },
      } as never);

      const res = await PATCH(
        createReq({ maxConcurrentTickets: 10 }),
        { params: Promise.resolve({ id: 'tech-1' }) }
      );

      expect(res.status).toBe(403);
      expect(mockDb.user.update).not.toHaveBeenCalled();
    });
  });

  describe('POST', () => {
    const validPayload = {
      startDate: '2026-12-10T09:00:00.000Z',
      endDate: '2026-12-11T18:00:00.000Z',
      reason: 'ON_LEAVE',
      notes: 'Permiso personal',
    };

    it('should deny MANAGER targeting ADMIN or SUPER_ADMIN with 403 (#98)', async () => {
      for (const targetRole of ['ADMIN', 'SUPER_ADMIN'] as const) {
        vi.clearAllMocks();
        vi.mocked(auth).mockResolvedValueOnce({
          user: { id: 'manager-1', tenantId: 'tenant-1', role: 'MANAGER' },
        } as never);
        vi.mocked(getTenantPrisma).mockReturnValue(mockDb as unknown as ReturnType<typeof getTenantPrisma>);
        mockDb.user.findFirst.mockResolvedValueOnce({
          id: 'target-1',
          role: targetRole,
          tenantId: 'tenant-1',
        });

        const res = await POST(createReq(validPayload), {
          params: Promise.resolve({ id: 'target-1' }),
        });

        expect(res.status).toBe(403);
        expect(mockDb.technicianUnavailability.create).not.toHaveBeenCalled();
        expect(logAction).not.toHaveBeenCalled();
      }
    });

    it('should deny ADMIN targeting SUPER_ADMIN with 403 (#98)', async () => {
      vi.mocked(auth).mockResolvedValueOnce({
        user: { id: 'admin-1', tenantId: 'tenant-1', role: 'ADMIN' },
      } as never);
      mockDb.user.findFirst.mockResolvedValueOnce({
        id: 'super-1',
        role: 'SUPER_ADMIN',
        tenantId: 'tenant-1',
      });

      const res = await POST(createReq(validPayload), {
        params: Promise.resolve({ id: 'super-1' }),
      });

      expect(res.status).toBe(403);
      expect(mockDb.technicianUnavailability.create).not.toHaveBeenCalled();
    });

    it('should allow TECHNICIAN self-unavailability creation with 201 (#98)', async () => {
      vi.mocked(auth).mockResolvedValueOnce({
        user: { id: 'tech-1', tenantId: 'tenant-1', role: 'TECHNICIAN' },
      } as never);
      mockDb.user.findFirst.mockResolvedValueOnce({
        id: 'tech-1',
        role: 'TECHNICIAN',
        tenantId: 'tenant-1',
      });
      mockDb.technicianUnavailability.create.mockResolvedValueOnce({
        id: 'unavail-1',
        userId: 'tech-1',
        reason: 'ON_LEAVE',
      });

      const res = await POST(createReq(validPayload), {
        params: Promise.resolve({ id: 'tech-1' }),
      });

      expect(res.status).toBe(201);
      expect(mockDb.technicianUnavailability.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'tech-1',
            reason: 'ON_LEAVE',
            notes: 'Permiso personal',
          }),
        })
      );
      expect(logAction).toHaveBeenCalledTimes(1);
    });
  });
});
