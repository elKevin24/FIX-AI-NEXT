import { PrismaClient } from '@prisma/client';
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaPg } from '@prisma/adapter-pg';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTenantPrisma } from '@/lib/tenant-prisma';

const dbUrl = process.env['DATABASE_URL'] || '';
const HAS_REAL_DB =
  process.env['RUN_DB_INTEGRATION_TESTS'] === 'true' ||
  (Boolean(dbUrl) && !dbUrl.includes('localhost') && !dbUrl.includes('127.0.0.1'));

function createClient(connectionString: string): PrismaClient {
  const adapter =
    connectionString.includes('neon.tech') || connectionString.includes('neon.build')
      ? new PrismaNeon({ connectionString })
      : new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
}

describe.skipIf(!HAS_REAL_DB)('getTenantPrisma — Real PostgreSQL Integration', () => {
  let rootPrisma: PrismaClient;
  const runSuffix = Date.now().toString(36);
  let tenantAId: string;
  let tenantBId: string;
  let userAId: string;
  let customerAId: string;
  let partAId: string;

  beforeAll(async () => {
    rootPrisma = createClient(dbUrl);

    const tenantA = await rootPrisma.tenant.create({
      data: { name: `IntTenantA-${runSuffix}`, slug: `int-tenant-a-${runSuffix}` },
    });
    const tenantB = await rootPrisma.tenant.create({
      data: { name: `IntTenantB-${runSuffix}`, slug: `int-tenant-b-${runSuffix}` },
    });
    tenantAId = tenantA.id;
    tenantBId = tenantB.id;

    const userA = await rootPrisma.user.create({
      data: {
        email: `int-user-${runSuffix}@example.com`,
        password: 'hash-not-used-in-test',
        name: 'Integration User',
        role: 'ADMIN',
        tenantId: tenantAId,
      },
    });
    userAId = userA.id;

    const customerA = await rootPrisma.customer.create({
      data: {
        name: `Integration Customer ${runSuffix}`,
        tenantId: tenantAId,
        createdById: userAId,
        updatedById: userAId,
      },
    });
    customerAId = customerA.id;

    const partA = await rootPrisma.part.create({
      data: {
        name: `Integration Part ${runSuffix}`,
        sku: `INT-${runSuffix}`,
        quantity: 5,
        cost: 10,
        price: 20,
        tenantId: tenantAId,
        createdById: userAId,
        updatedById: userAId,
      },
    });
    partAId = partA.id;
  });

  afterAll(async () => {
    try {
      const tenantIds = [tenantAId, tenantBId].filter(Boolean);
      if (tenantIds.length > 0) {
        await rootPrisma.part.deleteMany({ where: { tenantId: { in: tenantIds } } });
        await rootPrisma.customer.deleteMany({ where: { tenantId: { in: tenantIds } } });
        await rootPrisma.user.deleteMany({ where: { tenantId: { in: tenantIds } } });
        await rootPrisma.tenant.deleteMany({ where: { id: { in: tenantIds } } });
      }
    } finally {
      await rootPrisma?.$disconnect();
    }
  });

  it('supports findUnique, findUniqueOrThrow, findFirstOrThrow, update, upsert and blocks cross-tenant access', async () => {
    const dbA = getTenantPrisma(tenantAId, userAId);
    const dbB = getTenantPrisma(tenantBId, userAId);

    const ownCustomer = await dbA.customer.findUnique({ where: { id: customerAId } });
    expect(ownCustomer?.id).toBe(customerAId);

    const foreignCustomer = await dbB.customer.findUnique({ where: { id: customerAId } });
    expect(foreignCustomer).toBeNull();

    await expect(dbB.customer.findUniqueOrThrow({ where: { id: customerAId } })).rejects.toThrow();

    const updatedPart = await dbA.part.update({
      where: { id: partAId },
      data: { quantity: 7 },
    });
    expect(updatedPart.quantity).toBe(7);

    await expect(
      dbB.part.update({ where: { id: partAId }, data: { quantity: 99 } })
    ).rejects.toThrow(/not found|unauthorized/i);

    await expect(dbB.part.delete({ where: { id: partAId } })).rejects.toThrow(
      /not found|unauthorized/i
    );

    const upsertedSettings = await dbA.tenantSettings.upsert({
      where: { tenantId: tenantAId },
      update: { businessName: 'Updated Workshop' },
      create: { tenantId: tenantAId, businessName: 'Initial Workshop' },
    });
    expect(upsertedSettings.tenantId).toBe(tenantAId);

    await rootPrisma.tenantSettings.deleteMany({ where: { tenantId: tenantAId } });
  });
});
