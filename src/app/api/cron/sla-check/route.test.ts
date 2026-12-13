import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GET } from './route';

const mocks = vi.hoisted(() => ({
  settingsFindMany: vi.fn(),
  ticketFindMany: vi.fn(),
  notificationFindFirst: vi.fn(),
  notificationCreate: vi.fn(),
  sendEmail: vi.fn(),
  slaBreachEmail: vi.fn(() => null),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    tenantSettings: { findMany: mocks.settingsFindMany },
    ticket: { findMany: mocks.ticketFindMany },
    notification: { findFirst: mocks.notificationFindFirst, create: mocks.notificationCreate },
  },
}));

vi.mock('@/lib/tenant-prisma', () => ({
  getTenantPrisma: () => ({
    ticket: { findMany: mocks.ticketFindMany },
    notification: { findFirst: mocks.notificationFindFirst, create: mocks.notificationCreate },
  }),
}));

vi.mock('@/lib/email-service', () => ({ sendEmail: mocks.sendEmail }));

vi.mock('@/emails/SLABreach', () => ({ SLABreachEmail: mocks.slaBreachEmail }));

const AUTH_HEADER = { authorization: 'Bearer super-secret-cron-token-123' };
const MINUTE = 60 * 1000;

function buildSettings(overrides: Record<string, unknown> = {}) {
  return {
    tenantId: 'tenant-1',
    slaEmailEnabled: true,
    slaInAppEnabled: true,
    slaWarningPercent: 50,
    slaCriticalPercent: 80,
    ...overrides,
  };
}

function buildTicket(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ticket-1',
    ticketNumber: 'T-001',
    title: 'Pantalla rota',
    dueDate: new Date(Date.now() + 10 * MINUTE),
    createdAt: new Date(Date.now() - 90 * MINUTE),
    assignedTo: { id: 'user-1', name: 'Tecnico', email: 'tech@example.com' },
    ...overrides,
  };
}

describe('/api/cron/sla-check', () => {
  const originalCronSecret = process.env['CRON_SECRET'];

  beforeEach(() => {
    vi.clearAllMocks();
    process.env['CRON_SECRET'] = 'super-secret-cron-token-123';
    mocks.settingsFindMany.mockResolvedValue([]);
    mocks.ticketFindMany.mockResolvedValue([]);
    mocks.notificationFindFirst.mockResolvedValue(null);
    mocks.notificationCreate.mockResolvedValue({ id: 'notification-1' });
    mocks.sendEmail.mockResolvedValue({ success: true });
  });

  afterEach(() => {
    if (originalCronSecret === undefined) delete process.env['CRON_SECRET'];
    else process.env['CRON_SECRET'] = originalCronSecret;
  });

  it('returns 401 when the authorization header is missing or invalid', async () => {
    const missing = await GET(new Request('http://localhost/api/cron/sla-check'));
    expect(missing.status).toBe(401);

    const wrong = await GET(
      new Request('http://localhost/api/cron/sla-check', {
        headers: { authorization: 'Bearer wrong-token' },
      })
    );
    expect(wrong.status).toBe(401);
    expect(mocks.settingsFindMany).not.toHaveBeenCalled();
  });

  it('returns 200 with zero notifications when no tenant has SLA notifications enabled', async () => {
    const res = await GET(new Request('http://localhost/api/cron/sla-check', { headers: AUTH_HEADER }));

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ success: true, notificationsSent: 0 });
    expect(mocks.settingsFindMany).toHaveBeenCalledWith({
      where: { OR: [{ slaEmailEnabled: true }, { slaInAppEnabled: true }] },
    });
  });

  it('sends email and in-app notification for a critical SLA ticket', async () => {
    mocks.settingsFindMany.mockResolvedValue([buildSettings()]);
    mocks.ticketFindMany.mockResolvedValue([buildTicket()]);

    const res = await GET(new Request('http://localhost/api/cron/sla-check', { headers: AUTH_HEADER }));

    await expect(res.json()).resolves.toEqual({ success: true, notificationsSent: 1 });
    expect(mocks.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'tech@example.com',
        subject: expect.stringContaining('CRÍTICO'),
        text: expect.stringContaining('T-001'),
        react: null,
      })
    );
    expect(mocks.notificationCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-1',
        tenantId: 'tenant-1',
        type: 'SLA_CRITICAL',
        title: expect.stringContaining('CRÍTICO'),
        link: '/dashboard/tickets/ticket-1',
      }),
    });
    expect(mocks.ticketFindMany).toHaveBeenCalledWith({
      where: {
        tenantId: 'tenant-1',
        status: { notIn: ['CLOSED', 'CANCELLED', 'RESOLVED', 'DELETED', 'REJECTED'] },
        dueDate: { not: null },
        assignedToId: { not: null },
      },
      include: { assignedTo: { select: { id: true, name: true, email: true } } },
    });
  });

  it('sends a warning notification when consumption is between warning and critical', async () => {
    mocks.settingsFindMany.mockResolvedValue([buildSettings()]);
    mocks.ticketFindMany.mockResolvedValue([
      buildTicket({
        dueDate: new Date(Date.now() + 40 * MINUTE),
        createdAt: new Date(Date.now() - 60 * MINUTE),
      }),
    ]);

    await GET(new Request('http://localhost/api/cron/sla-check', { headers: AUTH_HEADER }));

    expect(mocks.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ subject: expect.stringContaining('Advertencia') })
    );
    expect(mocks.notificationCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: 'SLA_WARNING' }),
    });
  });

  it('skips a ticket whose SLA consumption is below the warning threshold', async () => {
    mocks.settingsFindMany.mockResolvedValue([buildSettings()]);
    mocks.ticketFindMany.mockResolvedValue([
      buildTicket({
        dueDate: new Date(Date.now() + 90 * MINUTE),
        createdAt: new Date(Date.now() - 10 * MINUTE),
      }),
    ]);

    const res = await GET(
      new Request('http://localhost/api/cron/sla-check', { headers: AUTH_HEADER })
    );

    await expect(res.json()).resolves.toEqual({ success: true, notificationsSent: 0 });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect(mocks.notificationCreate).not.toHaveBeenCalled();
  });

  it('deduplicates notifications sent within the last 24 hours', async () => {
    mocks.settingsFindMany.mockResolvedValue([buildSettings()]);
    mocks.ticketFindMany.mockResolvedValue([buildTicket()]);
    mocks.notificationFindFirst.mockResolvedValue({ id: 'existing-notification' });

    const res = await GET(
      new Request('http://localhost/api/cron/sla-check', { headers: AUTH_HEADER })
    );

    await expect(res.json()).resolves.toEqual({ success: true, notificationsSent: 0 });
    expect(mocks.notificationFindFirst).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        link: { contains: 'ticket-1' },
        title: { contains: 'CRÍTICO' },
        createdAt: { gte: expect.any(Date) },
      },
    });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect(mocks.notificationCreate).not.toHaveBeenCalled();
  });

  it('respects per-channel settings (in-app only, then email only)', async () => {
    mocks.settingsFindMany.mockResolvedValue([
      buildSettings({ slaEmailEnabled: false, slaInAppEnabled: true }),
    ]);
    mocks.ticketFindMany.mockResolvedValue([buildTicket()]);

    await GET(new Request('http://localhost/api/cron/sla-check', { headers: AUTH_HEADER }));
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect(mocks.notificationCreate).toHaveBeenCalledTimes(1);

    mocks.notificationCreate.mockClear();
    mocks.settingsFindMany.mockResolvedValue([
      buildSettings({ slaEmailEnabled: true, slaInAppEnabled: false }),
    ]);
    await GET(new Request('http://localhost/api/cron/sla-check', { headers: AUTH_HEADER }));
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    expect(mocks.notificationCreate).not.toHaveBeenCalled();
  });

  it('continues processing other tickets when one ticket fails', async () => {
    mocks.settingsFindMany.mockResolvedValue([buildSettings()]);
    mocks.ticketFindMany.mockResolvedValue([
      buildTicket({ id: 'ticket-bad' }),
      buildTicket({ id: 'ticket-good' }),
    ]);
    mocks.sendEmail.mockRejectedValueOnce(new Error('smtp down'));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await GET(
      new Request('http://localhost/api/cron/sla-check', { headers: AUTH_HEADER })
    );

    await expect(res.json()).resolves.toEqual({ success: true, notificationsSent: 1 });
    expect(consoleError).toHaveBeenCalledWith(
      '[SLACheck] Failed processing SLA for ticket ticket-bad:',
      expect.any(Error)
    );
    consoleError.mockRestore();
  });

  it('returns 500 when the settings query fails', async () => {
    mocks.settingsFindMany.mockRejectedValue(new Error('db down'));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await GET(new Request('http://localhost/api/cron/sla-check', { headers: AUTH_HEADER }));

    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toEqual({ error: 'Internal Server Error' });
    consoleError.mockRestore();
  });
});
