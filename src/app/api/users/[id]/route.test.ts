import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, PATCH, DELETE } from './route';
import { GET as GET_USERS, POST as POST_USER } from '../route';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { AuthorizationError } from '@/lib/auth-utils';

vi.mock('@/auth');
vi.mock('@/lib/tenant-prisma');
vi.mock('next/server', () => ({
  NextResponse: {
    json: vi.fn((data, init) => ({ data, init, status: init?.status || 200 })),
  },
}));

const ACTOR_ID = '550e8400-e29b-41d4-a716-446655440001';
const TARGET_ID = '550e8400-e29b-41d4-a716-446655440002';
const TENANT_ID = '550e8400-e29b-41d4-a716-446655440010';
const OTHER_TENANT_ID = '550e8400-e29b-41d4-a716-446655440099';

describe('Users API Routes RBAC (#98)', () => {
  const mockDb: any = {
    user: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (getTenantPrisma as any).mockReturnValue(mockDb);
    mockDb.auditLog.create.mockResolvedValue({});
  });

  const makeReq = (body?: unknown) =>
    ({
      json: async () => body,
    }) as any;

  describe('GET /api/users', () => {
    it('returns 403 for VIEWER and TECHNICIAN', async () => {
      for (const role of ['VIEWER', 'TECHNICIAN'] as const) {
        vi.mocked(auth).mockResolvedValue({
          user: { id: ACTOR_ID, tenantId: TENANT_ID, role },
        } as any);

        const res = await GET_USERS(makeReq());
        expect(res.status).toBe(403);
        expect(mockDb.user.findMany).not.toHaveBeenCalled();
      }
    });

    it('allows MANAGER and ADMIN to list tenant users', async () => {
      mockDb.user.findMany.mockResolvedValue([{ id: TARGET_ID, email: 'u@test.com', role: 'TECHNICIAN' }]);

      for (const role of ['MANAGER', 'ADMIN'] as const) {
        vi.mocked(auth).mockResolvedValue({
          user: { id: ACTOR_ID, tenantId: TENANT_ID, role },
        } as any);

        const res = await GET_USERS(makeReq());
        expect(res.status).toBe(200);
        expect((res as any).data).toHaveLength(1);
      }
    });
  });

  describe('POST /api/users', () => {
    it('returns 403 when AuthorizationError is thrown by CreateManagedUserUseCase', async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: ACTOR_ID, tenantId: TENANT_ID, role: 'TECHNICIAN' },
      } as any);

      const res = await POST_USER(
        makeReq({
          email: 'new@test.com',
          name: 'New User',
          role: 'VIEWER',
        })
      );

      expect(res.status).toBe(403);
      expect(mockDb.user.create).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/users/[id]', () => {
    it('returns 403 when VIEWER or TECHNICIAN requests another user', async () => {
      for (const role of ['VIEWER', 'TECHNICIAN'] as const) {
        vi.mocked(auth).mockResolvedValue({
          user: { id: ACTOR_ID, tenantId: TENANT_ID, role },
        } as any);

        const res = await GET(makeReq(), { params: Promise.resolve({ id: TARGET_ID }) });
        expect(res.status).toBe(403);
        expect(mockDb.user.findFirst).not.toHaveBeenCalled();
      }
    });

    it('allows VIEWER or TECHNICIAN to fetch their own profile (isSelf)', async () => {
      mockDb.user.findFirst.mockResolvedValue({
        id: ACTOR_ID,
        email: 'self@test.com',
        name: 'Self',
        role: 'TECHNICIAN',
      });

      vi.mocked(auth).mockResolvedValue({
        user: { id: ACTOR_ID, tenantId: TENANT_ID, role: 'TECHNICIAN' },
      } as any);

      const res = await GET(makeReq(), { params: Promise.resolve({ id: ACTOR_ID }) });
      expect(res.status).toBe(200);
      expect((res as any).data.id).toBe(ACTOR_ID);
    });

    it('allows MANAGER and ADMIN to fetch another user in same tenant', async () => {
      mockDb.user.findFirst.mockResolvedValue({
        id: TARGET_ID,
        email: 'target@test.com',
        name: 'Target',
        role: 'TECHNICIAN',
      });

      for (const role of ['MANAGER', 'ADMIN'] as const) {
        vi.mocked(auth).mockResolvedValue({
          user: { id: ACTOR_ID, tenantId: TENANT_ID, role },
        } as any);

        const res = await GET(makeReq(), { params: Promise.resolve({ id: TARGET_ID }) });
        expect(res.status).toBe(200);
      }
    });
  });

  describe('PATCH /api/users/[id]', () => {
    it('returns 403 when AuthorizationError is thrown (TECHNICIAN/VIEWER editing another user)', async () => {
      mockDb.user.findUnique.mockResolvedValue({
        id: TARGET_ID,
        email: 'target@test.com',
        name: 'Target',
        role: 'VIEWER',
        tenantId: TENANT_ID,
      });

      for (const role of ['VIEWER', 'TECHNICIAN'] as const) {
        vi.mocked(auth).mockResolvedValue({
          user: { id: ACTOR_ID, tenantId: TENANT_ID, role },
        } as any);

        const res = await PATCH(makeReq({ name: 'Hacked Name' }), {
          params: Promise.resolve({ id: TARGET_ID }),
        });

        expect(res.status).toBe(403);
        expect(mockDb.user.update).not.toHaveBeenCalled();
      }
    });

    it('returns 403 on cross-tenant AuthorizationError in PATCH', async () => {
      mockDb.user.findUnique.mockResolvedValue({
        id: TARGET_ID,
        email: 'foreign@test.com',
        name: 'Foreign',
        role: 'VIEWER',
        tenantId: OTHER_TENANT_ID,
      });

      vi.mocked(auth).mockResolvedValue({
        user: { id: ACTOR_ID, tenantId: TENANT_ID, role: 'ADMIN' },
      } as any);

      const res = await PATCH(makeReq({ name: 'Cross Tenant' }), {
        params: Promise.resolve({ id: TARGET_ID }),
      });

      expect(res.status).toBe(403);
      expect(mockDb.user.update).not.toHaveBeenCalled();
    });

    it('returns 200 when ADMIN updates a lower-hierarchy user', async () => {
      mockDb.user.findUnique.mockResolvedValue({
        id: TARGET_ID,
        email: 'tech@test.com',
        firstName: 'Tech',
        lastName: 'One',
        name: 'Tech One',
        role: 'TECHNICIAN',
        tenantId: TENANT_ID,
      });
      mockDb.user.update.mockResolvedValue({
        id: TARGET_ID,
        email: 'tech@test.com',
        name: 'Tech Updated',
        role: 'TECHNICIAN',
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      vi.mocked(auth).mockResolvedValue({
        user: { id: ACTOR_ID, tenantId: TENANT_ID, role: 'ADMIN' },
      } as any);

      const res = await PATCH(makeReq({ name: 'Tech Updated' }), {
        params: Promise.resolve({ id: TARGET_ID }),
      });

      expect(res.status).toBe(200);
      expect((res as any).data.name).toBe('Tech Updated');
    });

    it('returns 403 (not 500) when MANAGER targets ADMIN or SUPER_ADMIN (#98)', async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: ACTOR_ID, tenantId: TENANT_ID, role: 'MANAGER' },
      } as any);

      for (const targetRole of ['ADMIN', 'SUPER_ADMIN'] as const) {
        mockDb.user.findUnique.mockResolvedValueOnce({
          id: TARGET_ID,
          email: 'higher@test.com',
          name: 'Higher Role',
          role: targetRole,
          tenantId: TENANT_ID,
        });

        const res = await PATCH(makeReq({ name: 'Tampered Name' }), {
          params: Promise.resolve({ id: TARGET_ID }),
        });

        expect(res.status).toBe(403);
        expect(mockDb.user.update).not.toHaveBeenCalled();
      }
    });
  });

  describe('DELETE /api/users/[id]', () => {
    it('returns 403 for MANAGER (lacks canDeleteUsers)', async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: ACTOR_ID, tenantId: TENANT_ID, role: 'MANAGER' },
      } as any);

      const res = await DELETE(makeReq(), { params: Promise.resolve({ id: TARGET_ID }) });
      expect(res.status).toBe(403);
      expect(mockDb.user.delete).not.toHaveBeenCalled();
    });

    it('returns 403 when AuthorizationError is thrown on hierarchy check', async () => {
      mockDb.user.findUnique.mockResolvedValue({
        id: TARGET_ID,
        email: 'other-admin@test.com',
        role: 'ADMIN',
        tenantId: TENANT_ID,
      });
      vi.mocked(auth).mockResolvedValue({
        user: { id: ACTOR_ID, tenantId: TENANT_ID, role: 'ADMIN' },
      } as any);

      const res = await DELETE(makeReq(), { params: Promise.resolve({ id: TARGET_ID }) });
      expect(res.status).toBe(403);
      expect(new AuthorizationError().statusCode).toBe(403);
    });
  });
});
