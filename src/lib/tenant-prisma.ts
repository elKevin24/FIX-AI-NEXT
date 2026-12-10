import 'server-only';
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
  findFirst(args?: QueryArgs): Promise<unknown>;
  findFirstOrThrow(args?: QueryArgs): Promise<unknown>;
  update(args: QueryArgs): Promise<unknown>;
  create(args: QueryArgs): Promise<unknown>;
}

interface PrismaErrorWithCode extends Error {
  code?: string;
}

function createNotFoundError(message: string): PrismaErrorWithCode {
  const error: PrismaErrorWithCode = new Error(message);
  error.code = 'P2025';
  return error;
}

function getDelegateClient(model: string): TenantDelegateClient {
  const delegate = toDelegateKey(model);
  const clientRecord = prisma as unknown as Record<string, TenantDelegateClient | undefined>;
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

  return prisma.$extends({
    query: {
      $allModels: {
        async findMany({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) return query(args);
          return query({ ...(args ?? {}), where: { ...(args?.where ?? {}), tenantId } });
        },

        async findFirst({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) return query(args);
          return query({ ...(args ?? {}), where: { ...(args?.where ?? {}), tenantId } });
        },

        async findUnique({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) return query(args);
          const { where, select, include, ...rest } = args ?? {};
          const newArgs: QueryArgs = { ...rest, where: { ...(where ?? {}), tenantId } };
          if (select) newArgs.select = select;
          if (include) newArgs.include = include;
          return getDelegateClient(model).findFirst(newArgs);
        },

        async findUniqueOrThrow({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) return query(args);
          const { where, select, include, ...rest } = args ?? {};
          const newArgs: QueryArgs = { ...rest, where: { ...(where ?? {}), tenantId } };
          if (select) newArgs.select = select;
          if (include) newArgs.include = include;
          return getDelegateClient(model).findFirstOrThrow(newArgs);
        },

        async findFirstOrThrow({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) return query(args);
          return query({ ...(args ?? {}), where: { ...(args?.where ?? {}), tenantId } });
        },

        async count({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) return query(args);
          return query({ ...(args ?? {}), where: { ...(args?.where ?? {}), tenantId } });
        },

        async aggregate({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) return query(args);
          return query({ ...(args ?? {}), where: { ...(args?.where ?? {}), tenantId } });
        },

        async groupBy({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) return query(args);
          return query({ ...(args ?? {}), where: { ...(args?.where ?? {}), tenantId } });
        },

        async deleteMany({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) return query(args);
          return query({ ...(args ?? {}), where: { ...(args?.where ?? {}), tenantId } });
        },

        async create({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) return query(args);
          const rawData = (!Array.isArray(args?.data) ? args?.data : undefined) ?? {};
          const data = withAuditFields(
            model,
            userId,
            { ...rawData, tenantId },
            { created: true, updated: true }
          );
          return query({ ...(args ?? {}), data });
        },

        async createMany({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) return query(args);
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
          return query({ ...(args ?? {}), data: enrichedData });
        },

        async update({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) return query(args);
          const scopedWhere = { ...(args?.where ?? {}), tenantId };
          const record = await getDelegateClient(model).findFirst({
            where: scopedWhere,
            select: { id: true },
          });
          if (!record) {
            throw createNotFoundError('Record to update not found or unauthorized.');
          }
          const rawData = (!Array.isArray(args?.data) ? args?.data : undefined) ?? {};
          const data = withAuditFields(model, userId, rawData, { updated: true });
          return query({ ...(args ?? {}), where: scopedWhere, data });
        },

        async upsert({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) return query(args);
          const scopedWhere = { ...(args?.where ?? {}), tenantId };
          const delegateClient = getDelegateClient(model);
          const existing = await delegateClient.findFirst({
            where: scopedWhere,
            select: { id: true },
          });

          const { select, include } = args ?? {};
          const projection: QueryArgs = {
            ...(select ? { select } : {}),
            ...(include ? { include } : {}),
          };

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
        },

        async updateMany({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) return query(args);
          const where = { ...(args?.where ?? {}), tenantId };
          const rawData = (!Array.isArray(args?.data) ? args?.data : undefined) ?? {};
          const data = withAuditFields(model, userId, rawData, { updated: true });
          return query({ ...(args ?? {}), where, data });
        },

        async delete({ model, args, query }: ModelQueryParams) {
          if (!isTenantModel(model)) return query(args);
          const scopedWhere = { ...(args?.where ?? {}), tenantId };
          const record = await getDelegateClient(model).findFirst({
            where: scopedWhere,
            select: { id: true },
          });
          if (!record) {
            throw createNotFoundError('Record to delete not found or unauthorized.');
          }
          return query({ ...(args ?? {}), where: scopedWhere });
        },
      },
    },
  }) as unknown as PrismaClient;
}
