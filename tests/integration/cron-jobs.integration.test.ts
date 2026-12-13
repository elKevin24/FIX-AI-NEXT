import { PrismaClient } from '@prisma/client';
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaPg } from '@prisma/adapter-pg';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { MarkExpiredQuotationsUseCase } from '@/use-cases/quotations';
import { GET as slaCheckCron } from '@/app/api/cron/sla-check/route';

const dbUrl = process.env['DATABASE_URL'] || '';
const RUN_INTEGRATION =
  process.env['RUN_DB_INTEGRATION_TESTS'] === 'true' && Boolean(dbUrl);

function createClient(connectionString: string): PrismaClient {
  const adapter =
    connectionString.includes('neon.tech') || connectionString.includes('neon.build')
      ? new PrismaNeon({ connectionString })
      : new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
}

interface SeededTenant {
  tenantId: string;
  userId: string;
  ticketId: string;
  expiredDraftId: string;
  expiredAcceptedId: string;
}

/**
 * F19: crons con BD real.
 *
 * - Cotizaciones: ejecuta `MarkExpiredQuotationsUseCase` (el mismo use case que
 *   usa `markExpiredQuotations()` y que el cron de cotizaciones consume vía
 *   `checkExpiringQuotations`).
 * - SLA: ejecuta el handler real `GET /api/cron/sla-check` con un
 *   `CRON_SECRET` temporal. Para aislar la ejecución, las settings SLA de otros
 *   tenants se pausan durante la llamada y se restauran al terminar.
 *
 * Todos los datos se siembran con un sufijo único y se eliminan en afterAll.
 */
describe.skipIf(!RUN_INTEGRATION)('Cron jobs contra PostgreSQL real (F19)', () => {
  let rootPrisma: PrismaClient;
  const runSuffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const cronSecret = `integration-cron-secret-${runSuffix}`;
  const seeded: SeededTenant[] = [];
  let originalCronSecret: string | undefined;

  beforeAll(async () => {
    rootPrisma = createClient(dbUrl);
    originalCronSecret = process.env['CRON_SECRET'];
    process.env['CRON_SECRET'] = cronSecret;

    for (const label of ['A', 'B']) {
      const tenant = await rootPrisma.tenant.create({
        data: {
          name: `CronTenant${label}-${runSuffix}`,
          slug: `cron-tenant-${label.toLowerCase()}-${runSuffix}`,
        },
      });

      const user = await rootPrisma.user.create({
        data: {
          email: `cron-user-${label.toLowerCase()}-${runSuffix}@example.com`,
          password: 'hash-not-used-in-test',
          name: `Cron User ${label}`,
          role: 'ADMIN',
          tenantId: tenant.id,
        },
      });

      await rootPrisma.tenantSettings.create({
        data: {
          tenantId: tenant.id,
          slaWarningPercent: 50,
          slaCriticalPercent: 80,
          // Sin email: el cron solo debe crear notificaciones in-app.
          slaEmailEnabled: false,
          slaInAppEnabled: true,
        },
      });

      const customer = await rootPrisma.customer.create({
        data: {
          name: `Cron Customer ${label} ${runSuffix}`,
          tenantId: tenant.id,
          createdById: user.id,
          updatedById: user.id,
        },
      });

      // Ticket con SLA vencido: createdAt hace 2h, dueDate hace 1h => 200% consumido.
      const ticket = await rootPrisma.ticket.create({
        data: {
          title: `Cron SLA ticket ${label} ${runSuffix}`,
          description: 'Ticket sembrado para el cron de SLA',
          tenantId: tenant.id,
          customerId: customer.id,
          assignedToId: user.id,
          createdById: user.id,
          updatedById: user.id,
          createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
          dueDate: new Date(Date.now() - 60 * 60 * 1000),
        },
      });

      const expiredDraft = await rootPrisma.pOSQuotation.create({
        data: {
          quotationNumber: `COT-CRON-${label}-${runSuffix}`,
          customerName: `Cron Customer ${label}`,
          total: 10,
          status: 'DRAFT',
          validUntil: new Date(Date.now() - 60 * 60 * 1000),
          tenantId: tenant.id,
          createdById: user.id,
        },
      });

      // No debe expirar: el cron solo toca DRAFT/SENT.
      const expiredAccepted = await rootPrisma.pOSQuotation.create({
        data: {
          quotationNumber: `COT-CRON-ACC-${label}-${runSuffix}`,
          customerName: `Cron Customer ${label}`,
          total: 10,
          status: 'ACCEPTED',
          validUntil: new Date(Date.now() - 60 * 60 * 1000),
          tenantId: tenant.id,
          createdById: user.id,
        },
      });

      seeded.push({
        tenantId: tenant.id,
        userId: user.id,
        ticketId: ticket.id,
        expiredDraftId: expiredDraft.id,
        expiredAcceptedId: expiredAccepted.id,
      });
    }
  });

  afterAll(async () => {
    try {
      if (originalCronSecret === undefined) delete process.env['CRON_SECRET'];
      else process.env['CRON_SECRET'] = originalCronSecret;

      const tenantIds = seeded.map((entry) => entry.tenantId);
      if (tenantIds.length > 0 && rootPrisma) {
        await rootPrisma.notification.deleteMany({ where: { tenantId: { in: tenantIds } } });
        await rootPrisma.auditLog.deleteMany({ where: { tenantId: { in: tenantIds } } });
        await rootPrisma.pOSQuotation.deleteMany({ where: { tenantId: { in: tenantIds } } });
        await rootPrisma.ticket.deleteMany({ where: { tenantId: { in: tenantIds } } });
        await rootPrisma.customer.deleteMany({ where: { tenantId: { in: tenantIds } } });
        await rootPrisma.tenantSettings.deleteMany({ where: { tenantId: { in: tenantIds } } });
        await rootPrisma.user.deleteMany({ where: { tenantId: { in: tenantIds } } });
        await rootPrisma.tenant.deleteMany({ where: { id: { in: tenantIds } } });
      }
    } finally {
      await rootPrisma?.$disconnect();
    }
  });

  it('MarkExpiredQuotationsUseCase expira solo DRAFT/SENT por tenant', async () => {
    for (const entry of seeded) {
      const tenantDb = getTenantPrisma(entry.tenantId);
      const result = await MarkExpiredQuotationsUseCase.execute(tenantDb);

      expect(result).toEqual({ success: true, expiredCount: 1 });

      const expired = await rootPrisma.pOSQuotation.findUnique({
        where: { id: entry.expiredDraftId },
      });
      expect(expired?.status).toBe('EXPIRED');

      const accepted = await rootPrisma.pOSQuotation.findUnique({
        where: { id: entry.expiredAcceptedId },
      });
      expect(accepted?.status).toBe('ACCEPTED');
    }
  });

  it('el cron de SLA crea una notificación crítica por ticket vencido', async () => {
    // Aislar: pausar las settings SLA de otros tenants durante esta llamada.
    const otherSettings = await rootPrisma.tenantSettings.findMany({
      where: {
        OR: [{ slaEmailEnabled: true }, { slaInAppEnabled: true }],
        tenantId: { notIn: seeded.map((entry) => entry.tenantId) },
      },
      select: { tenantId: true, slaEmailEnabled: true, slaInAppEnabled: true },
    });

    if (otherSettings.length > 0) {
      await rootPrisma.tenantSettings.updateMany({
        where: { tenantId: { in: otherSettings.map((setting) => setting.tenantId) } },
        data: { slaEmailEnabled: false, slaInAppEnabled: false },
      });
    }

    try {
      const response = await slaCheckCron(
        new Request('http://localhost/api/cron/sla-check', {
          headers: { authorization: `Bearer ${cronSecret}` },
        })
      );

      expect(response.status).toBe(200);
      const body = (await response.json()) as { success: boolean; notificationsSent: number };
      expect(body.success).toBe(true);
      // Un ticket vencido por tenant sembrado (puede haber más si otro test
      // habilita settings SLA en paralelo justo en esta ventana).
      expect(body.notificationsSent).toBeGreaterThanOrEqual(seeded.length);

      for (const entry of seeded) {
        const notifications = await rootPrisma.notification.findMany({
          where: {
            tenantId: entry.tenantId,
            userId: entry.userId,
            type: 'SLA_CRITICAL',
            link: `/dashboard/tickets/${entry.ticketId}`,
          },
        });
        expect(notifications).toHaveLength(1);
        expect(notifications[0]?.title).toContain('CRÍTICO');
      }
    } finally {
      // Restaurar exactamente el estado previo de las settings pausadas.
      for (const setting of otherSettings) {
        await rootPrisma.tenantSettings.updateMany({
          where: { tenantId: setting.tenantId },
          data: {
            slaEmailEnabled: setting.slaEmailEnabled,
            slaInAppEnabled: setting.slaInAppEnabled,
          },
        });
      }
    }
  });
});
