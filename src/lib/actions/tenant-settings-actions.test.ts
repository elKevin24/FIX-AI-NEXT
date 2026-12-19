import { describe, it, expect, vi, beforeEach } from 'vitest';
import { updateTenantSettings } from './tenant-settings-actions';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { revalidatePath } from 'next/cache';

vi.mock('@/auth');
vi.mock('@/lib/tenant-prisma');
vi.mock('next/cache');

describe('Tenant Settings Actions RBAC (BUG-09)', () => {
  const mockDb: any = {
    tenantSettings: {
      findUnique: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
      upsert: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (getTenantPrisma as any).mockReturnValue(mockDb);
  });

  it.each(['MANAGER', 'TECHNICIAN', 'VIEWER'])(
    'denies updateTenantSettings for role %s without canManageTenantSettings',
    async (role) => {
      (auth as any).mockResolvedValueOnce({
        user: { id: 'u1', tenantId: 't1', role },
      });

      const result = await updateTenantSettings({
        businessName: 'Hack Workshop',
      });

      expect(result.success).toBe(false);
      expect(result.error).toMatch(/permiso/i);
      expect(mockDb.tenantSettings.findUnique).not.toHaveBeenCalled();
      expect(mockDb.tenantSettings.update).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    }
  );

  it('allows ADMIN to update tenant settings', async () => {
    (auth as any).mockResolvedValueOnce({
      user: { id: 'u1', tenantId: 't1', role: 'ADMIN' },
    });
    const updatedRecord = {
      id: 's1',
      tenantId: 't1',
      businessName: 'ElectroFix GT',
      businessNIT: null,
      businessAddress: null,
      businessPhone: null,
      businessEmail: null,
      logoUrl: null,
      taxRate: 12,
      taxName: 'IVA',
      currency: 'GTQ',
      invoicePrefix: 'FAC',
      invoiceFooter: null,
    };
    mockDb.tenantSettings.findUnique.mockResolvedValueOnce({ id: 's1', tenantId: 't1' });
    mockDb.tenantSettings.update.mockResolvedValueOnce(updatedRecord);
    mockDb.tenantSettings.create.mockResolvedValueOnce(updatedRecord);
    mockDb.tenantSettings.upsert.mockResolvedValueOnce(updatedRecord);

    const result = await updateTenantSettings({
      businessName: 'ElectroFix GT',
      taxRate: 12,
      taxName: 'IVA',
      currency: 'GTQ',
    });

    expect(result.success).toBe(true);
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/settings/business');
  });
});
