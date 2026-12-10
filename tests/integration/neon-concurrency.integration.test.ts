import { randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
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

describe.skipIf(!HAS_REAL_DB)('Neon Postgres Integration - Real Concurrency Safety', () => {
  let prisma: PrismaClient;
  let testPartId: string;
  const runSuffix = Date.now().toString(36);
  const tenantId = randomUUID();
  const userId = randomUUID();

  beforeAll(async () => {
    prisma = createClient(dbUrl);

    await prisma.tenant.create({
      data: {
        id: tenantId,
        name: `ConcurrencyTenant-${runSuffix}`,
        slug: `conc-tenant-${runSuffix}`,
      },
    });

    await prisma.user.create({
      data: {
        id: userId,
        email: `conc-user-${runSuffix}@example.com`,
        password: 'hash-not-used-in-test',
        name: 'Concurrency User',
        role: 'ADMIN',
        tenantId,
      },
    });

    const created = await prisma.part.create({
      data: {
        name: 'Test Part - Concurrency',
        sku: `CONC-${runSuffix}`,
        quantity: 1,
        cost: new Prisma.Decimal('10.00'),
        price: new Prisma.Decimal('15.00'),
        tenantId,
        createdById: userId,
        updatedById: userId,
        minStock: 0,
      },
    });

    testPartId = created.id;
  });

  afterAll(async () => {
    try {
      if (prisma) {
        await prisma.part.deleteMany({
          where: { tenantId },
        });
        await prisma.user.deleteMany({
          where: { tenantId },
        });
        await prisma.tenant.deleteMany({
          where: { id: tenantId },
        });
      }
    } finally {
      await prisma?.$disconnect();
    }
  });

  it(
    'should never allow more than one concurrent worker to consume the last unit under SERIALIZABLE isolation',
    { timeout: 30000 },
    async () => {
    const tenantDb = getTenantPrisma(tenantId, userId);

    const workers = Array.from({ length: 10 }, (_, index) => index);

    const results = await Promise.all(
      workers.map(async () => {
        try {
          const result = await tenantDb.$transaction(
            async (tx) => {
              const current = await tx.part.findFirst({
                where: { id: testPartId, tenantId },
              });

              if (!current || current.quantity < 1) {
                throw new Error('Stock insuficiente');
              }

              const updated = await tx.part.update({
                where: { id: testPartId, tenantId },
                data: { quantity: { decrement: 1 } },
              });

              return { count: 1, updated };
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
          );

          return { ok: true, data: result };
        } catch (error) {
          const message = error instanceof Error ? error.message : 'unknown error';
          const code = (error as { code?: string })?.code;
          return {
            ok: false,
            error: message,
            isSerializationError:
              code === 'P2034' ||
              message.toLowerCase().includes('could not serialize access') ||
              message.toLowerCase().includes('write conflict') ||
              message.toLowerCase().includes('deadlock') ||
              message.toLowerCase().includes('serializable'),
          };
        }
      }),
    );

    const successes = results.filter((r) => r.ok);
    const failures = results.filter((r) => !r.ok);

    expect(successes).toHaveLength(1);
    expect(successes[0]?.data.count).toBe(1);
    expect(failures.length).toBe(9);

    const finalPart = await tenantDb.part.findFirst({
      where: { id: testPartId, tenantId },
    });

    expect(finalPart?.quantity).toBe(0);
    // Bajo concurrencia SERIALIZABLE las fallas pueden ser errores de serialización,
    // "stock insuficiente" (por condición de carrera) u otros errores de transacción
    // (timeout, deadlock, conexión). Lo clave es que solo 1 tuvo éxito y el stock llegó a 0.
    expect(failures.every((failure) => failure.isSerializationError || failure.error.includes('Stock insuficiente') || failure.error.includes('could not serialize') || failure.error.includes('deadlock') || failure.error.includes('timeout') || failure.error.includes('connection'))).toBe(true);
  });
});
