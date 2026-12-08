import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from './route';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';

vi.mock('@/auth');
vi.mock('@/lib/tenant-prisma');
vi.mock('next/server', () => ({
  NextResponse: {
    json: vi.fn((data, init) => ({ data, init, status: init?.status || 200 })),
  },
}));

const ACTOR_ID = '550e8400-e29b-41d4-a716-446655440001';
const TENANT_ID = '550e8400-e29b-41d4-a716-446655440010';

describe('Users API Route — POST /api/users RBAC (#98)', () => {
  const mockDb: any = {
    user: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (getTenantPrisma as any).mockReturnValue(mockDb);
    mockDb.user.findFirst.mockResolvedValue(null);
    mockDb.auditLog.create.mockResolvedValue({});
  });

  const makeReq = (body?: unknown) =>
    ({
      json: async () => body,
    }) as any;

  it('returns 403 (not 500) when MANAGER attempts to create a user with role ADMIN (#98)', async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: ACTOR_ID, tenantId: TENANT_ID, role: 'MANAGER' },
    } as any);

    const res = await POST(
      makeReq({
        email: 'escalated-admin@test.com',
        name: 'Escalated Admin',
        role: 'ADMIN',
      })
    );

    expect(res.status).toBe(403);
    expect(mockDb.user.create).not.toHaveBeenCalled();
  });

  it('returns 403 when TECHNICIAN attempts to create a user', async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: ACTOR_ID, tenantId: TENANT_ID, role: 'TECHNICIAN' },
    } as any);

    const res = await POST(
      makeReq({
        email: 'new-viewer@test.com',
        name: 'New Viewer',
        role: 'VIEWER',
      })
    );

    expect(res.status).toBe(403);
    expect(mockDb.user.create).not.toHaveBeenCalled();
  });

  it('returns 201 when ADMIN creates a TECHNICIAN user', async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: ACTOR_ID, tenantId: TENANT_ID, role: 'ADMIN' },
    } as any);
    mockDb.user.create.mockResolvedValue({
      id: '550e8400-e29b-41d4-a716-446655440099',
      email: 'tech@test.com',
      name: 'Tech User',
      role: 'TECHNICIAN',
      createdAt: new Date(),
    });

    const res = await POST(
      makeReq({
        email: 'tech@test.com',
        name: 'Tech User',
        role: 'TECHNICIAN',
      })
    );

    expect(res.status).toBe(201);
    expect(mockDb.user.create).toHaveBeenCalledTimes(1);
  });
});
