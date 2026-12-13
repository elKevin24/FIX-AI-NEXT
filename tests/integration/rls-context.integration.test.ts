import { describe, it, expect } from 'vitest';
import { prisma } from '@/lib/prisma';
import { withTenantRlsContext, withSystemRlsContext } from '@/lib/rls-context';

// Requiere PostgreSQL real (job E2E de CI). Localmente se omite.
const runDbIntegrationTests =
  process.env['RUN_DB_INTEGRATION_TESTS'] === 'true' && Boolean(process.env['DATABASE_URL']);

describe.skipIf(!runDbIntegrationTests)('RLS context against PostgreSQL (#88)', () => {
  const tenantId = '550e8400-e29b-41d4-a716-446655440088';

  it('fija app.current_tenant_id solo dentro de la transacción', async () => {
    const inside = await withTenantRlsContext(prisma, tenantId, async (tx) => {
      const rows = await tx.$queryRaw<Array<{ value: string | null }>>`
        SELECT current_setting('app.current_tenant_id', true) AS value
      `;
      return rows[0]?.value ?? null;
    });

    expect(inside).toBe(tenantId);

    const after = await prisma.$queryRaw<Array<{ value: string | null }>>`
      SELECT current_setting('app.current_tenant_id', true) AS value
    `;
    expect(after[0]?.value ?? '').toBe('');
  });

  it('withSystemRlsContext activa app.bypass_rls dentro de la transacción', async () => {
    const inside = await withSystemRlsContext(prisma, async (tx) => {
      const rows = await tx.$queryRaw<Array<{ value: string | null }>>`
        SELECT current_setting('app.bypass_rls', true) AS value
      `;
      return rows[0]?.value ?? null;
    });

    expect(inside).toBe('on');
  });
});
