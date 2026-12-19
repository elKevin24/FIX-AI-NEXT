import 'server-only';
import { AsyncLocalStorage } from 'node:async_hooks';
import { PrismaClient } from '@prisma/client';
import { prisma } from './prisma';

const TENANTED_MODELS = new Set([
  'Ticket', 'Customer', 'Part', 'Invoice', 'POSSale',
  'Payment', 'Notification', 'CashTransaction', 'PurchaseOrder',
  'AuditLog', 'ServiceTemplate', 'CashRegister', 'TenantSettings',
  'POSQuotation', 'CreditNote', 'User', 'SessionLog', 'UserPresence',
  'TechnicianUnavailability',
  'TicketSequence', 'POSSaleSequence',
  'InvoiceSequence', 'PaymentSequence', 'QuotationSequence', 'CreditNoteSequence',
]);

function toDelegateKey(model: string): string {
  return model.charAt(0).toLowerCase() + model.slice(1);
}

const MODELS_WITH_CREATED_BY = new Set([
  'User', 'Customer', 'Ticket', 'Part', 'PurchaseOrder',
  'ServiceTemplate', 'Invoice', 'CashTransaction',
  'POSSale', 'POSQuotation', 'CreditNote',
]);

const MODELS_WITH_UPDATED_BY = new Set([
  'User', 'Customer', 'Ticket', 'Part', 'PurchaseOrder',
  'ServiceTemplate', 'Invoice',
]);

function isTenantModel(model: string): boolean {
  return TENANTED_MODELS.has(model);
}

function hasCreatedBy(model: string): boolean {
  return MODELS_WITH_CREATED_BY.has(model);
}

function hasUpdatedBy(model: string): boolean {
  return MODELS_WITH_UPDATED_BY.has(model);
}

type RecordMap = Record<string, unknown>;

interface QueryArgs {
  where?: RecordMap;
  select?: unknown;
  include?: unknown;
  data?: RecordMap | RecordMap[];
  create?: RecordMap;
  update?: RecordMap;
  [key: string]: unknown;
}

type QueryExecutor = (args?: QueryArgs) => Promise<unknown>;

interface ModelQueryParams {
  model: string;
  args?: QueryArgs;
  query: QueryExecutor;
}

interface TenantDelegateClient {
  findMany(args?: QueryArgs): Promise<unknown>;
  findFirst(args?: QueryArgs): Promise<unknown>;
  findFirstOrThrow(args?: QueryArgs): Promise<unknown>;
  count(args?: QueryArgs): Promise<unknown>;
  aggregate(args?: QueryArgs): Promise<unknown>;
  groupBy(args?: QueryArgs): Promise<unknown>;
  create(args: QueryArgs): Promise<unknown>;
  createMany(args: QueryArgs): Promise<unknown>;
  update(args: QueryArgs): Promise<unknown>;
  upsert(args: QueryArgs): Promise<unknown>;
  updateMany(args: QueryArgs): Promise<unknown>;
  delete(args: QueryArgs): Promise<unknown>;
  deleteMany(args?: QueryArgs): Promise<unknown>;
}

interface RawSqlExecutor {
  $executeRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<number>;
  $queryRaw?(query: TemplateStringsArray, ...values: unknown[]): Promise<unknown>;
}

interface TenantTxContext {
  tenantId: string;
  tx: unknown;
}

const tenantRlsStorage = new AsyncLocalStorage<TenantTxContext>();

function isPhysicalRlsActive(): boolean {
  if (process.env['ENABLE_PHYSICAL_RLS'] === 'true') return true;
  if (process.env['ENABLE_PHYSICAL_RLS'] === 'false') return false;
  return process.env['NODE_ENV'] !== 'test' && process.env['VITEST'] !== 'true';
}

async function applyTenantRlsGuc(tx: unknown, tenantId: string): Promise<void> {
  const rawTx = tx as Partial<RawSqlExecutor> | null | undefined;
  if (rawTx && typeof rawTx.$executeRaw === 'function') {
    await rawTx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantId}, true), set_config('app.bypass_rls', 'off', true)`;
  }
}

interface PrismaErrorWithCode extends Error {
  code?: string;
}

function createNotFoundError(message: string): PrismaErrorWithCode {
  const error: PrismaErrorWithCode = new Error(message);
  error.code = 'P2025';
  return error;
}

function getDelegateClient(model: string, clientOverride?: unknown): TenantDelegateClient {
  const delegate = toDelegateKey(model);
  const activeClient = clientOverride ?? tenantRlsStorage.getStore()?.tx ?? prisma;
  const clientRecord = activeClient as unknown as Record<string, TenantDelegateClient | undefined>;
  const client = clientRecord[delegate];
  if (!client) {
    throw new Error(`Prisma delegate "${delegate}" not found for model "${model}"`);
  }
  return client;
}

function withAuditFields(
  model: string,
  userId: string | undefined,
  payload: RecordMap,
  options: { created?: boolean; updated?: boolean }
): RecordMap {
  if (!userId) return payload;
  const enriched = { ...payload };
  if (options.created && hasCreatedBy(model) && !enriched['createdById'] && !enriched['createdBy']) {
    enriched['createdById'] = userId;
  }
  if (options.updated && hasUpdatedBy(model) && !enriched['updatedById'] && !enriched['updatedBy']) {
    enriched['updatedById'] = userId;
  }
  return enriched;
}

export function getTenantPrisma(tenantId: string, userId?: string): PrismaClient {
  if (!tenantId) {
    throw new Error('tenantId es requerido para aislar la base de datos');
  }
  if (userId !== undefined && !userId) {
    throw new Error('userId es requerido para la auditoría');
  }

  async function runScopedOperation<T>(
    executeWithTx: (txOverride?: unknown) => Promise<T>,
    fallbackDirect: () => Promise<T>
  ): Promise<T> {
    const active = tenantRlsStorage.getStore();
    if (active && active.tenantId === tenantId) {
      return fallbackDirect();
    }
    if (!isPhysicalRlsActive() || typeof prisma.$transaction !== 'function') {
      return fallbackDirect();
    }
    return prisma.$transaction(async (rawTx) => {
      await applyTenantRlsGuc(rawTx, tenantId);
      return tenantRlsStorage.run({ tenantId, tx: rawTx }, () => executeWithTx(rawTx));
    });
  }

  const extended = prisma.$extends({
    query: {
      $allModels: {
        async findMany({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) {
            return runScopedOperation(
              (tx) => getDelegateClient(model, tx).findMany(args),
              () => query(args)
            );
          }
          const scopedArgs = { ...(args ?? {}), where: { ...(args?.where ?? {}), tenantId } };
          return runScopedOperation(
            (tx) => getDelegateClient(model, tx).findMany(scopedArgs),
            () => query(scopedArgs)
          );
        },

        async findFirst({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) {
            return runScopedOperation(
              (tx) => getDelegateClient(model, tx).findFirst(args),
              () => query(args)
            );
          }
          const scopedArgs = { ...(args ?? {}), where: { ...(args?.where ?? {}), tenantId } };
          return runScopedOperation(
            (tx) => getDelegateClient(model, tx).findFirst(scopedArgs),
            () => query(scopedArgs)
          );
        },

        async findUnique({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) {
            return runScopedOperation(
              (tx) => getDelegateClient(model, tx).findFirst(args),
              () => query(args)
            );
          }
          const { where, select, include, ...rest } = args ?? {};
          const newArgs: QueryArgs = { ...rest, where: { ...(where ?? {}), tenantId } };
          if (select) newArgs.select = select;
          if (include) newArgs.include = include;
          return runScopedOperation(
            (tx) => getDelegateClient(model, tx).findFirst(newArgs),
            () => getDelegateClient(model).findFirst(newArgs)
          );
        },

        async findUniqueOrThrow({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) {
            return runScopedOperation(
              (tx) => getDelegateClient(model, tx).findFirstOrThrow(args),
              () => query(args)
            );
          }
          const { where, select, include, ...rest } = args ?? {};
          const newArgs: QueryArgs = { ...rest, where: { ...(where ?? {}), tenantId } };
          if (select) newArgs.select = select;
          if (include) newArgs.include = include;
          return runScopedOperation(
            (tx) => getDelegateClient(model, tx).findFirstOrThrow(newArgs),
            () => getDelegateClient(model).findFirstOrThrow(newArgs)
          );
        },

        async findFirstOrThrow({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) {
            return runScopedOperation(
              (tx) => getDelegateClient(model, tx).findFirstOrThrow(args),
              () => query(args)
            );
          }
          const scopedArgs = { ...(args ?? {}), where: { ...(args?.where ?? {}), tenantId } };
          return runScopedOperation(
            (tx) => getDelegateClient(model, tx).findFirstOrThrow(scopedArgs),
            () => query(scopedArgs)
          );
        },

        async count({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) {
            return runScopedOperation(
              (tx) => getDelegateClient(model, tx).count(args),
              () => query(args)
            );
          }
          const scopedArgs = { ...(args ?? {}), where: { ...(args?.where ?? {}), tenantId } };
          return runScopedOperation(
            (tx) => getDelegateClient(model, tx).count(scopedArgs),
            () => query(scopedArgs)
          );
        },

        async aggregate({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) {
            return runScopedOperation(
              (tx) => getDelegateClient(model, tx).aggregate(args),
              () => query(args)
            );
          }
          const scopedArgs = { ...(args ?? {}), where: { ...(args?.where ?? {}), tenantId } };
          return runScopedOperation(
            (tx) => getDelegateClient(model, tx).aggregate(scopedArgs),
            () => query(scopedArgs)
          );
        },

        async groupBy({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) {
            return runScopedOperation(
              (tx) => getDelegateClient(model, tx).groupBy(args),
              () => query(args)
            );
          }
          const scopedArgs = { ...(args ?? {}), where: { ...(args?.where ?? {}), tenantId } };
          return runScopedOperation(
            (tx) => getDelegateClient(model, tx).groupBy(scopedArgs),
            () => query(scopedArgs)
          );
        },

        async deleteMany({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) {
            return runScopedOperation(
              (tx) => getDelegateClient(model, tx).deleteMany(args),
              () => query(args)
            );
          }
          const scopedArgs = { ...(args ?? {}), where: { ...(args?.where ?? {}), tenantId } };
          return runScopedOperation(
            (tx) => getDelegateClient(model, tx).deleteMany(scopedArgs),
            () => query(scopedArgs)
          );
        },

        async create({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) {
            return runScopedOperation(
              (tx) => getDelegateClient(model, tx).create(args ?? { data: {} }),
              () => query(args)
            );
          }
          const rawData = (!Array.isArray(args?.data) ? args?.data : undefined) ?? {};
          const data = withAuditFields(
            model,
            userId,
            { ...rawData, tenantId },
            { created: true, updated: true }
          );
          const scopedArgs = { ...(args ?? {}), data };
          return runScopedOperation(
            (tx) => getDelegateClient(model, tx).create(scopedArgs),
            () => query(scopedArgs)
          );
        },

        async createMany({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) {
            return runScopedOperation(
              (tx) => getDelegateClient(model, tx).createMany(args ?? { data: [] }),
              () => query(args)
            );
          }
          const data = args?.data;
          const enrichedData = Array.isArray(data)
            ? data.map((item) =>
                withAuditFields(model, userId, { ...item, tenantId }, { created: true, updated: true })
              )
            : withAuditFields(
                model,
                userId,
                { ...(data ?? {}), tenantId },
                { created: true, updated: true }
              );
          const scopedArgs = { ...(args ?? {}), data: enrichedData };
          return runScopedOperation(
            (tx) => getDelegateClient(model, tx).createMany(scopedArgs),
            () => query(scopedArgs)
          );
        },

        async update({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) {
            return runScopedOperation(
              (tx) => getDelegateClient(model, tx).update(args ?? { where: {}, data: {} }),
              () => query(args)
            );
          }
          const scopedWhere = { ...(args?.where ?? {}), tenantId };
          const rawData = (!Array.isArray(args?.data) ? args?.data : undefined) ?? {};
          const data = withAuditFields(model, userId, rawData, { updated: true });

          return runScopedOperation(
            async (tx) => {
              const delegate = getDelegateClient(model, tx);
              const record = await delegate.findFirst({ where: scopedWhere, select: { id: true } });
              if (!record) {
                throw createNotFoundError('Record to update not found or unauthorized.');
              }
              return delegate.update({ ...(args ?? {}), where: scopedWhere, data });
            },
            async () => {
              const record = await getDelegateClient(model).findFirst({
                where: scopedWhere,
                select: { id: true },
              });
              if (!record) {
                throw createNotFoundError('Record to update not found or unauthorized.');
              }
              return query({ ...(args ?? {}), where: scopedWhere, data });
            }
          );
        },

        async upsert({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) {
            return runScopedOperation(
              (tx) => getDelegateClient(model, tx).upsert(args ?? { where: {}, create: {}, update: {} }),
              () => query(args)
            );
          }
          const scopedWhere = { ...(args?.where ?? {}), tenantId };
          const { select, include } = args ?? {};
          const projection: QueryArgs = {
            ...(select ? { select } : {}),
            ...(include ? { include } : {}),
          };

          const executeUpsert = async (tx?: unknown) => {
            const delegateClient = getDelegateClient(model, tx);
            const existing = await delegateClient.findFirst({
              where: scopedWhere,
              select: { id: true },
            });

            if (existing) {
              const updateData = withAuditFields(
                model,
                userId,
                args?.update ?? {},
                { updated: true }
              );
              return delegateClient.update({
                where: scopedWhere,
                data: updateData,
                ...projection,
              });
            }

            const createData = withAuditFields(
              model,
              userId,
              { ...(args?.create ?? {}), tenantId },
              { created: true, updated: true }
            );
            return delegateClient.create({
              data: createData,
              ...projection,
            });
          };

          return runScopedOperation(
            (tx) => executeUpsert(tx),
            () => executeUpsert()
          );
        },

        async updateMany({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) {
            return runScopedOperation(
              (tx) => getDelegateClient(model, tx).updateMany(args ?? { data: {} }),
              () => query(args)
            );
          }
          const where = { ...(args?.where ?? {}), tenantId };
          const rawData = (!Array.isArray(args?.data) ? args?.data : undefined) ?? {};
          const data = withAuditFields(model, userId, rawData, { updated: true });
          const scopedArgs = { ...(args ?? {}), where, data };
          return runScopedOperation(
            (tx) => getDelegateClient(model, tx).updateMany(scopedArgs),
            () => query(scopedArgs)
          );
        },

        async delete({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) {
            return runScopedOperation(
              (tx) => getDelegateClient(model, tx).delete(args ?? { where: {} }),
              () => query(args)
            );
          }
          const scopedWhere = { ...(args?.where ?? {}), tenantId };

          return runScopedOperation(
            async (tx) => {
              const delegate = getDelegateClient(model, tx);
              const record = await delegate.findFirst({ where: scopedWhere, select: { id: true } });
              if (!record) {
                throw createNotFoundError('Record to delete not found or unauthorized.');
              }
              return delegate.delete({ ...(args ?? {}), where: scopedWhere });
            },
            async () => {
              const record = await getDelegateClient(model).findFirst({
                where: scopedWhere,
                select: { id: true },
              });
              if (!record) {
                throw createNotFoundError('Record to delete not found or unauthorized.');
              }
              return query({ ...(args ?? {}), where: scopedWhere });
            }
          );
        },
      },
    },
  });

  // Preserve unit-test mock shape when $extends returns a test double without $transaction
  const extRecord = extended as unknown as Record<string, unknown>;
  if (typeof extRecord['$transaction'] !== 'function') {
    return extended as unknown as PrismaClient;
  }

  return new Proxy(extended, {
    get(target, prop, receiver) {
      if (prop === '$transaction') {
        return (arg: unknown, options?: unknown) => {
          if (typeof arg === 'function') {
            return (target.$transaction as (fn: (tx: unknown) => Promise<unknown>, opts?: unknown) => Promise<unknown>)(
              async (tx) => {
                if (isPhysicalRlsActive()) {
                  await applyTenantRlsGuc(tx, tenantId);
                }
                return tenantRlsStorage.run({ tenantId, tx }, () =>
                  (arg as (tx: unknown) => Promise<unknown>)(tx)
                );
              },
              options
            );
          }
          return (target.$transaction as (ops: unknown, opts?: unknown) => Promise<unknown>)(arg, options);
        };
      }

      if (prop === '$queryRaw' || prop === '$executeRaw') {
        const methodName = prop;
        return (strings: TemplateStringsArray, ...values: unknown[]) => {
          const active = tenantRlsStorage.getStore();
          if (active && active.tenantId === tenantId) {
            const activeTx = active.tx as Record<string, (...a: unknown[]) => Promise<unknown>>;
            return activeTx[methodName]!(strings, ...values);
          }
          if (!isPhysicalRlsActive()) {
            const targetRecord = target as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
            return targetRecord[methodName]!(strings, ...values);
          }
          return prisma.$transaction(async (rawTx) => {
            await applyTenantRlsGuc(rawTx, tenantId);
            const rawTxRecord = rawTx as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
            return rawTxRecord[methodName]!(strings, ...values);
          });
        };
      }

      return Reflect.get(target, prop, receiver);
    },
  }) as unknown as PrismaClient;
}
