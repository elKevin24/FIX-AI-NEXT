import 'server-only';
import { PrismaClient } from '@prisma/client';
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaPg } from '@prisma/adapter-pg';

function createDatabaseAdapter(connectionString: string) {
  if (
    connectionString.includes('neon.tech') ||
    connectionString.includes('neon.build') ||
    process.env['PRISMA_ADAPTER'] === 'neon'
  ) {
    return new PrismaNeon({ connectionString });
  }
  return new PrismaPg({ connectionString });
}

function createUnconfiguredClient(): PrismaClient {
  const throwMissingDb = async () => {
    throw new Error('DATABASE_URL is not defined or database client failed to initialize');
  };

  const noOpModel = new Proxy(
    {},
    {
      get: () => throwMissingDb,
    }
  );

  return new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === '$queryRaw' || prop === '$executeRaw') {
          return throwMissingDb;
        }
        if (prop === '$connect' || prop === '$disconnect') {
          return async () => {};
        }
        if (prop === '$extends' || prop === '$transaction') {
          return () => createUnconfiguredClient();
        }
        return noOpModel;
      },
    }
  ) as unknown as PrismaClient;
}

const prismaClientSingleton = () => {
  const connectionString = process.env['DATABASE_URL'];
  const isBuildPhase = process.env['NEXT_PHASE'] === 'phase-production-build';
  const isProductionRuntime = process.env['NODE_ENV'] === 'production' && !isBuildPhase;

  if (!connectionString) {
    if (isProductionRuntime) {
      throw new Error('DATABASE_URL is required in production');
    }
    return createUnconfiguredClient();
  }

  try {
    const adapter = createDatabaseAdapter(connectionString);
    return new PrismaClient({ adapter });
  } catch (err) {
    if (isProductionRuntime) {
      throw err;
    }
    console.warn('[Prisma] Failed to initialize Prisma adapter in non-production:', err);
    return createUnconfiguredClient();
  }
};

type PrismaClientSingleton = ReturnType<typeof prismaClientSingleton>;

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClientSingleton | undefined;
};

export const prisma = globalForPrisma.prisma ?? prismaClientSingleton();

if (process.env['NODE_ENV'] !== 'production') globalForPrisma.prisma = prisma;
