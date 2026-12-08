import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, PATCH } from './route';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';

vi.mock('@/auth');
vi.mock('@/lib/tenant-prisma');
vi.mock('@/lib/ticket-notifications', () => ({
  notifyTicketStatusChange: vi.fn(),
  notifyTechnicianAssigned: vi.fn(),
}));
vi.mock('@/lib/notification-service', () => ({
  createNotification: vi.fn(),
}));
vi.mock('next/server', () => ({
  NextResponse: {
    json: vi.fn((data, init) => ({ data, init, status: init?.status || 200 })),
  },
}));

const TICKET_ID = '550e8400-e29b-41d4-a716-446655440000';
const TECH_A_ID = '550e8400-e29b-41d4-a716-446655440001';
const TECH_B_ID = '550e8400-e29b-41d4-a716-446655440002';
const ADMIN_ID = '550e8400-e29b-41d4-a716-446655440003';
const TENANT_ID = '550e8400-e29b-41d4-a716-446655440010';

describe('Tickets [id] API Route — PATCH RBAC & Atomicity (#98)', () => {
  let ticketRecord: any;

  const mockTx: any = {
    user: { findFirst: vi.fn() },
    technicianUnavailability: { findFirst: vi.fn() },
    partUsage: { delete: vi.fn() },
    ticket: {
      update: vi.fn(({ data }: any) => {
        Object.assign(ticketRecord, data);
        return Promise.resolve({ ...ticketRecord });
      }),
    },
    auditLog: { create: vi.fn() },
    ticketNote: { create: vi.fn() },
  };

  const mockDb: any = {
    ticket: {
      findUnique: vi.fn(() => Promise.resolve(ticketRecord ? { ...ticketRecord } : null)),
    },
    $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    ticketRecord = {
      id: TICKET_ID,
      ticketNumber: 'TK-0001',
      publicAccessToken: 'pub-tok-1',
      title: 'Laptop repair',
      status: 'OPEN',
      priority: 'MEDIUM',
      tenantId: TENANT_ID,
      customerId: 'cust-1',
      assignedToId: TECH_A_ID,
      partsUsed: [],
      customer: { id: 'cust-1', name: 'Carlos', email: 'carlos@test.com' },
      assignedTo: { id: TECH_A_ID, name: 'Tech A', email: 'techa@test.com' },
      deviceType: 'Laptop',
      deviceModel: 'XPS',
    };
    (getTenantPrisma as any).mockReturnValue(mockDb);
    mockTx.user.findFirst.mockResolvedValue({ id: TECH_B_ID });
    mockTx.technicianUnavailability.findFirst.mockResolvedValue(null);
    mockTx.auditLog.create.mockResolvedValue({});
    mockTx.ticketNote.create.mockResolvedValue({});
  });

  const makeReq = (body: unknown) =>
    ({
      json: async () => body,
    }) as any;

  it('does NOT mutate status when TECHNICIAN sends { status, assignedToId } and assignedToId fails with 403 (#98)', async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: TECH_A_ID, tenantId: TENANT_ID, role: 'TECHNICIAN', name: 'Tech A' },
    } as any);

    const res = await PATCH(
      makeReq({ status: 'IN_PROGRESS', assignedToId: TECH_B_ID }),
      { params: Promise.resolve({ id: TICKET_ID }) }
    );

    expect(res.status).toBe(403);
    expect(ticketRecord.status).toBe('OPEN');
    expect(ticketRecord.assignedToId).toBe(TECH_A_ID);
    expect(mockDb.$transaction).not.toHaveBeenCalled();
    expect(mockTx.ticket.update).not.toHaveBeenCalled();
  });

  it('returns 403 and leaves zero mutations when TECHNICIAN B patches TECHNICIAN A ticket (#98 IDOR)', async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: TECH_B_ID, tenantId: TENANT_ID, role: 'TECHNICIAN', name: 'Tech B' },
    } as any);

    const res = await PATCH(
      makeReq({ status: 'IN_PROGRESS', priority: 'HIGH' }),
      { params: Promise.resolve({ id: TICKET_ID }) }
    );

    expect(res.status).toBe(403);
    expect(ticketRecord.status).toBe('OPEN');
    expect(ticketRecord.priority).toBe('MEDIUM');
    expect(mockDb.$transaction).not.toHaveBeenCalled();
    expect(mockTx.ticket.update).not.toHaveBeenCalled();
  });

  it('returns 403 and leaves priority untouched when TECHNICIAN requests forbidden status transition (#98)', async () => {
    ticketRecord.status = 'RESOLVED';
    vi.mocked(auth).mockResolvedValue({
      user: { id: TECH_A_ID, tenantId: TENANT_ID, role: 'TECHNICIAN', name: 'Tech A' },
    } as any);

    const res = await PATCH(
      makeReq({ status: 'CLOSED', priority: 'URGENT' }),
      { params: Promise.resolve({ id: TICKET_ID }) }
    );

    expect(res.status).toBe(403);
    expect(ticketRecord.status).toBe('RESOLVED');
    expect(ticketRecord.priority).toBe('MEDIUM');
    expect(mockDb.$transaction).not.toHaveBeenCalled();
    expect(mockTx.ticket.update).not.toHaveBeenCalled();
  });

  it('returns 200 when TECHNICIAN updates status and priority on own assigned ticket', async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: TECH_A_ID, tenantId: TENANT_ID, role: 'TECHNICIAN', name: 'Tech A' },
    } as any);

    const res = await PATCH(
      makeReq({ status: 'IN_PROGRESS', priority: 'HIGH' }),
      { params: Promise.resolve({ id: TICKET_ID }) }
    );

    expect(res.status).toBe(200);
    expect(ticketRecord.status).toBe('IN_PROGRESS');
    expect(ticketRecord.priority).toBe('HIGH');
  });

  it('returns 200 when ADMIN updates status and reassigns assignedToId atomically', async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: ADMIN_ID, tenantId: TENANT_ID, role: 'ADMIN', name: 'Admin' },
    } as any);

    const res = await PATCH(
      makeReq({ status: 'IN_PROGRESS', assignedToId: TECH_B_ID }),
      { params: Promise.resolve({ id: TICKET_ID }) }
    );

    expect(res.status).toBe(200);
    expect(ticketRecord.status).toBe('IN_PROGRESS');
    expect(ticketRecord.assignedToId).toBe(TECH_B_ID);
  });

  it('returns 400 with zero DB mutations when sending { priority: HIGH, status: CANCELLED } without note on already-CANCELLED ticket (#98)', async () => {
    ticketRecord.status = 'CANCELLED';
    vi.mocked(auth).mockResolvedValue({
      user: { id: ADMIN_ID, tenantId: TENANT_ID, role: 'ADMIN', name: 'Admin' },
    } as any);

    const res = await PATCH(
      makeReq({ priority: 'HIGH', status: 'CANCELLED' }),
      { params: Promise.resolve({ id: TICKET_ID }) }
    );

    expect(res.status).toBe(400);
    expect(ticketRecord.status).toBe('CANCELLED');
    expect(ticketRecord.priority).toBe('MEDIUM');
    expect(mockDb.$transaction).not.toHaveBeenCalled();
    expect(mockTx.ticket.update).not.toHaveBeenCalled();
  });
});

describe('Tickets [id] API Route — GET RBAC (#81 / #98)', () => {
  let ticketRecord: any;

  const mockDb: any = {
    ticket: {
      findUnique: vi.fn(() => Promise.resolve(ticketRecord ? { ...ticketRecord } : null)),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    ticketRecord = {
      id: TICKET_ID,
      ticketNumber: 'TK-0001',
      title: 'Laptop repair',
      status: 'IN_PROGRESS',
      priority: 'MEDIUM',
      tenantId: TENANT_ID,
      customerId: 'cust-1',
      assignedToId: TECH_A_ID,
      partsUsed: [],
      customer: { id: 'cust-1', name: 'Carlos', email: 'carlos@test.com' },
      assignedTo: { id: TECH_A_ID, name: 'Tech A', email: 'techa@test.com' },
    };
    (getTenantPrisma as any).mockReturnValue(mockDb);
  });

  it('returns 401 when unauthenticated', async () => {
    vi.mocked(auth).mockResolvedValue(null as any);

    const res = await GET({} as any, { params: Promise.resolve({ id: TICKET_ID }) });
    expect(res.status).toBe(401);
  });

  it('returns 403 when TECHNICIAN B requests TECHNICIAN A ticket (#81 / #98)', async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: TECH_B_ID, tenantId: TENANT_ID, role: 'TECHNICIAN', name: 'Tech B' },
    } as any);

    const res = await GET({} as any, { params: Promise.resolve({ id: TICKET_ID }) });
    expect(res.status).toBe(403);
  });

  it('returns 403 when TECHNICIAN B requests unassigned non-OPEN ticket', async () => {
    ticketRecord.assignedToId = null;
    ticketRecord.status = 'IN_PROGRESS';
    vi.mocked(auth).mockResolvedValue({
      user: { id: TECH_B_ID, tenantId: TENANT_ID, role: 'TECHNICIAN', name: 'Tech B' },
    } as any);

    const res = await GET({} as any, { params: Promise.resolve({ id: TICKET_ID }) });
    expect(res.status).toBe(403);
  });

  it('returns 200 when TECHNICIAN A requests own assigned ticket', async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: TECH_A_ID, tenantId: TENANT_ID, role: 'TECHNICIAN', name: 'Tech A' },
    } as any);

    const res = await GET({} as any, { params: Promise.resolve({ id: TICKET_ID }) });
    expect(res.status).toBe(200);
    expect((res as any).data.id).toBe(TICKET_ID);
  });

  it('returns 200 when TECHNICIAN B requests unassigned OPEN pool ticket', async () => {
    ticketRecord.assignedToId = null;
    ticketRecord.status = 'OPEN';
    vi.mocked(auth).mockResolvedValue({
      user: { id: TECH_B_ID, tenantId: TENANT_ID, role: 'TECHNICIAN', name: 'Tech B' },
    } as any);

    const res = await GET({} as any, { params: Promise.resolve({ id: TICKET_ID }) });
    expect(res.status).toBe(200);
    expect((res as any).data.id).toBe(TICKET_ID);
  });

  it('returns 200 when ADMIN requests TECHNICIAN A ticket', async () => {
    vi.mocked(auth).mockResolvedValue({
      user: { id: ADMIN_ID, tenantId: TENANT_ID, role: 'ADMIN', name: 'Admin' },
    } as any);

    const res = await GET({} as any, { params: Promise.resolve({ id: TICKET_ID }) });
    expect(res.status).toBe(200);
    expect((res as any).data.id).toBe(TICKET_ID);
  });
});
