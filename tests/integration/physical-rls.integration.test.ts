import { PrismaClient } from '@prisma/client';
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaPg } from '@prisma/adapter-pg';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';

const dbUrl = process.env['DATABASE_URL'] || '';
const HAS_REAL_DB =
  process.env['RUN_DB_INTEGRATION_TESTS'] === 'true' ||
  (Boolean(dbUrl) && !dbUrl.includes('localhost') && !dbUrl.includes('127.0.0.1'));

const APP_USER_ROLE = 'rls_test_app_user';
const APP_USER_PASS = 'RlsTestAppUser#2026!';

function createClient(connectionString: string): PrismaClient {
  const adapter =
    connectionString.includes('neon.tech') || connectionString.includes('neon.build')
      ? new PrismaNeon({ connectionString })
      : new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
}

function buildRoleUrl(baseUrl: string, username: string, password: string): string {
  const parsed = new URL(baseUrl);
  parsed.username = username;
  parsed.password = password;
  return parsed.toString();
}

describe.skipIf(!HAS_REAL_DB)('Physical PostgreSQL RLS Isolation (#88)', () => {
  let ownerPrisma: PrismaClient;
  let appUserPrisma: PrismaClient;

  const runSuffix = Date.now().toString(36);
  let tenantAId: string;
  let tenantBId: string;
  let userAId: string;
  let customerAId: string;
  let customerBId: string;
  let ticketAId: string;
  let ticketBId: string;

  beforeAll(async () => {
    ownerPrisma = createClient(dbUrl);

    // Ensure a dedicated non-owner, NOBYPASSRLS role exists (mirrors scripts/provision-neon-app-user.sql)
    await ownerPrisma.$executeRawUnsafe(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${APP_USER_ROLE}') THEN
          CREATE ROLE ${APP_USER_ROLE} WITH LOGIN PASSWORD '${APP_USER_PASS}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
        ELSE
          ALTER ROLE ${APP_USER_ROLE} WITH LOGIN PASSWORD '${APP_USER_PASS}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
        END IF;
      END $$;
    `);
    await ownerPrisma.$executeRawUnsafe(`GRANT USAGE ON SCHEMA public TO ${APP_USER_ROLE}`);
    await ownerPrisma.$executeRawUnsafe(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${APP_USER_ROLE}`);
    await ownerPrisma.$executeRawUnsafe(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${APP_USER_ROLE}`);
    await ownerPrisma.$executeRawUnsafe(`GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO ${APP_USER_ROLE}`);

    const tenantA = await ownerPrisma.tenant.create({
      data: { name: `RlsTenantA-${runSuffix}`, slug: `rls-tenant-a-${runSuffix}` },
    });
    const tenantB = await ownerPrisma.tenant.create({
      data: { name: `RlsTenantB-${runSuffix}`, slug: `rls-tenant-b-${runSuffix}` },
    });
    tenantAId = tenantA.id;
    tenantBId = tenantB.id;

    const userA = await ownerPrisma.user.create({
      data: {
        email: `rls-user-a-${runSuffix}@example.com`,
        password: 'hash-not-used-in-test',
        name: 'RLS User A',
        role: 'ADMIN',
        tenantId: tenantAId,
      },
    });
    userAId = userA.id;

    const customerA = await ownerPrisma.customer.create({
      data: { name: `RlsCustA-${runSuffix}`, tenantId: tenantAId, createdById: userAId, updatedById: userAId },
    });
    const customerB = await ownerPrisma.customer.create({
      data: { name: `RlsCustB-${runSuffix}`, tenantId: tenantBId },
    });
    customerAId = customerA.id;
    customerBId = customerB.id;

    const ticketA = await ownerPrisma.ticket.create({
      data: {
        title: `RlsTicketA-${runSuffix}`,
        description: 'Tenant A ticket',
        tenantId: tenantAId,
        customerId: customerAId,
        createdById: userAId,
        updatedById: userAId,
      },
    });
    const ticketB = await ownerPrisma.ticket.create({
      data: {
        title: `RlsTicketB-${runSuffix}`,
        description: 'Tenant B ticket',
        tenantId: tenantBId,
        customerId: customerBId,
      },
    });
    ticketAId = ticketA.id;
    ticketBId = ticketB.id;

    await ownerPrisma.ticketNote.create({
      data: { ticketId: ticketBId, content: 'Secret Tenant B note', isInternal: true },
    });

    const appUserUrl = process.env['APP_USER_DATABASE_URL'] || buildRoleUrl(dbUrl, APP_USER_ROLE, APP_USER_PASS);
    appUserPrisma = createClient(appUserUrl);
  });

  afterAll(async () => {
    try {
      await appUserPrisma?.$disconnect();
      const tenantIds = [tenantAId, tenantBId].filter(Boolean);
      if (tenantIds.length > 0 && ownerPrisma) {
        await ownerPrisma.ticketNote.deleteMany({ where: { ticket: { tenantId: { in: tenantIds } } } });
        await ownerPrisma.ticket.deleteMany({ where: { tenantId: { in: tenantIds } } });
        await ownerPrisma.customer.deleteMany({ where: { tenantId: { in: tenantIds } } });
        await ownerPrisma.user.deleteMany({ where: { tenantId: { in: tenantIds } } });
        await ownerPrisma.tenant.deleteMany({ where: { id: { in: tenantIds } } });
      }
    } finally {
      await ownerPrisma?.$disconnect();
    }
  });

  it('verifies app_user does not have SUPERUSER or BYPASSRLS', async () => {
    const roles = await appUserPrisma.$queryRaw<
      Array<{ rolsuper: boolean; rolbypassrls: boolean }>
    >`SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`;

    expect(roles).toHaveLength(1);
    expect(roles[0]?.rolsuper).toBe(false);
    expect(roles[0]?.rolbypassrls).toBe(false);
  });

  it('enforces fail-closed RLS when no tenant context GUC is set', async () => {
    const visibleTickets = await appUserPrisma.ticket.findMany({
      where: { id: { in: [ticketAId, ticketBId] } },
    });
    expect(visibleTickets).toHaveLength(0);

    await expect(
      appUserPrisma.customer.create({
        data: { name: 'ShouldFailNoContext', tenantId: tenantAId },
      })
    ).rejects.toThrow(/row-level security|42501/i);
  });

  it('physically blocks cross-tenant SELECT, UPDATE, DELETE, and INSERT even on raw SQL', async () => {
    await appUserPrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantAId}, true), set_config('app.bypass_rls', 'off', true)`;

      // Tenant A sees its own ticket, never Tenant B's ticket
      const tickets = await tx.ticket.findMany({
        where: { id: { in: [ticketAId, ticketBId] } },
      });
      expect(tickets.map((t) => t.id)).toEqual([ticketAId]);

      // Child table isolation: Tenant B's ticket notes are invisible
      const foreignNotes = await tx.ticketNote.findMany({
        where: { ticketId: ticketBId },
      });
      expect(foreignNotes).toHaveLength(0);

      // Raw SQL UPDATE/DELETE targeting Tenant B's row affects 0 rows
      const updatedRows = await tx.$executeRaw`
        UPDATE "tickets" SET "title" = 'HACKED' WHERE "id" = ${ticketBId}::uuid
      `;
      expect(updatedRows).toBe(0);

      const deletedRows = await tx.$executeRaw`
        DELETE FROM "tickets" WHERE "id" = ${ticketBId}::uuid
      `;
      expect(deletedRows).toBe(0);

      // Inserting a row with Tenant B's tenantId is rejected by WITH CHECK
      await expect(
        tx.$executeRaw`
          INSERT INTO "customers" ("id", "name", "tenantId", "createdAt", "updatedAt")
          VALUES (gen_random_uuid(), 'CrossTenantInsert', ${tenantBId}::uuid, NOW(), NOW())
        `
      ).rejects.toThrow(/row-level security|42501/i);
    });
  });

  it('allows system bypass inside transaction and resets GUC after commit', async () => {
    const countInSystemTx = await appUserPrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'on', true), set_config('app.current_tenant_id', '', true)`;
      return tx.ticket.count({
        where: { id: { in: [ticketAId, ticketBId] } },
      });
    });

    expect(countInSystemTx).toBe(2);

    // After transaction completes, SET LOCAL must be cleared so subsequent queries are fail-closed again
    const afterCommit = await appUserPrisma.ticket.findMany({
      where: { id: { in: [ticketAId, ticketBId] } },
    });
    expect(afterCommit).toHaveLength(0);
  });
});
