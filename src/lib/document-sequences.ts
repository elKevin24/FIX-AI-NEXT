import 'server-only';
import { Prisma } from '@prisma/client';

export type DocumentSequenceKind = 'invoice' | 'payment' | 'quotation' | 'credit_note';

type RawQueryClient = {
  $queryRaw?: (query: Prisma.Sql) => Promise<unknown>;
};

/**
 * Atomically increments and returns the next per-tenant, per-year sequence value
 * backed by PostgreSQL sequence tables (`INSERT ... ON CONFLICT DO UPDATE RETURNING`).
 * Falls back to `fallback()` when `$queryRaw` is unavailable (e.g. unit test mocks).
 */
export async function getNextAtomicSequence(
  db: RawQueryClient,
  kind: DocumentSequenceKind,
  tenantId: string,
  year: number,
  fallback: () => Promise<number>
): Promise<number> {
  if (typeof db.$queryRaw !== 'function') {
    return await fallback();
  }

  let rows: Array<{ last_value: number }> | undefined;

  switch (kind) {
    case 'invoice':
      rows = (await db.$queryRaw(Prisma.sql`
        INSERT INTO "invoice_sequences" ("tenant_id", "year", "last_value")
        VALUES (${tenantId}::uuid, ${year}, 1)
        ON CONFLICT ("tenant_id", "year")
        DO UPDATE SET "last_value" = "invoice_sequences"."last_value" + 1
        RETURNING "last_value"
      `)) as Array<{ last_value: number }>;
      break;
    case 'payment':
      rows = (await db.$queryRaw(Prisma.sql`
        INSERT INTO "payment_sequences" ("tenant_id", "year", "last_value")
        VALUES (${tenantId}::uuid, ${year}, 1)
        ON CONFLICT ("tenant_id", "year")
        DO UPDATE SET "last_value" = "payment_sequences"."last_value" + 1
        RETURNING "last_value"
      `)) as Array<{ last_value: number }>;
      break;
    case 'quotation':
      rows = (await db.$queryRaw(Prisma.sql`
        INSERT INTO "quotation_sequences" ("tenant_id", "year", "last_value")
        VALUES (${tenantId}::uuid, ${year}, 1)
        ON CONFLICT ("tenant_id", "year")
        DO UPDATE SET "last_value" = "quotation_sequences"."last_value" + 1
        RETURNING "last_value"
      `)) as Array<{ last_value: number }>;
      break;
    case 'credit_note':
      rows = (await db.$queryRaw(Prisma.sql`
        INSERT INTO "credit_note_sequences" ("tenant_id", "year", "last_value")
        VALUES (${tenantId}::uuid, ${year}, 1)
        ON CONFLICT ("tenant_id", "year")
        DO UPDATE SET "last_value" = "credit_note_sequences"."last_value" + 1
        RETURNING "last_value"
      `)) as Array<{ last_value: number }>;
      break;
  }

  const nextVal = Number(rows?.[0]?.last_value);
  if (!Number.isFinite(nextVal) || nextVal < 1) {
    // La query atómica sí respondió pero sin un valor válido: NO caer al
    // fallback no atómico (findFirst+1), que reintroduce la colisión (#115).
    // Solo se usa fallback cuando $queryRaw no existe (mocks de tests).
    throw new Error(`Secuencia atómica inválida para ${kind} (${tenantId}/${year})`);
  }
  return nextVal;
}

export function formatSequentialDocumentNumber(
  prefix: string,
  sequenceValue: number,
  paddingLength: number = 4
): string {
  return `${prefix}-${String(sequenceValue).padStart(paddingLength, '0')}`;
}
