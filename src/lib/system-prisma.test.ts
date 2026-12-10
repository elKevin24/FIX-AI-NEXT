import { describe, it, expect, vi, beforeEach } from 'vitest';
import { prisma } from './prisma';
import { runWithSystemContext, runWithTenantRlsContext } from './system-prisma';

vi.mock('./prisma', () => ({
  prisma: {
    $transaction: vi.fn(),
  },
}));

describe('system-prisma physical RLS helpers (#88)', () => {
  const TENANT_UUID = '123e4567-e89b-12d3-a456-426614174000';
  const mockTx = {
    $executeRaw: vi.fn().mockResolvedValue(1),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.$transaction).mockImplementation(
      ((cb: (tx: typeof mockTx) => Promise<unknown>) =>
        cb(mockTx)) as unknown as typeof prisma.$transaction
    );
  });

  it('runWithSystemContext executes directly when enforceRlsBypass is false', async () => {
    const op = vi.fn().mockResolvedValue('ok');
    const res = await runWithSystemContext(op);
    expect(res).toBe('ok');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('runWithSystemContext sets app.bypass_rls = on inside $transaction when enforceRlsBypass is true', async () => {
    const op = vi.fn().mockResolvedValue('bypass-ok');
    const res = await runWithSystemContext(op, { enforceRlsBypass: true });
    expect(res).toBe('bypass-ok');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(mockTx.$executeRaw).toHaveBeenCalledTimes(1);
  });

  it('runWithTenantRlsContext validates tenant UUID and binds app.current_tenant_id in $transaction', async () => {
    await expect(
      runWithTenantRlsContext('not-a-uuid', async () => 'fail')
    ).rejects.toThrow('Invalid tenantId');

    const res = await runWithTenantRlsContext(TENANT_UUID, async () => 'tenant-ok');
    expect(res).toBe('tenant-ok');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(mockTx.$executeRaw).toHaveBeenCalledTimes(1);
  });
});
