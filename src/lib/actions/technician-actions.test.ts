import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createUnavailability,
  deleteUnavailability,
  toggleTechnicianSpecialization,
} from '@/lib/actions/technician-actions';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';

vi.mock('@/auth', () => ({
  auth: vi.fn(),
}));

vi.mock('@/lib/tenant-prisma', () => ({
  getTenantPrisma: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

describe('Technician Availability Actions (#94 & #108)', () => {
  const ADMIN_ID = '123e4567-e89b-12d3-a456-426614174000';
  const TENANT_ID = '123e4567-e89b-12d3-a456-426614174001';
  const TECH_ID = '123e4567-e89b-12d3-a456-426614174002';
  const VIEWER_ID = '123e4567-e89b-12d3-a456-426614174003';

  const mockTenantDb = {
    technicianUnavailability: {
      findFirst: vi.fn(),
      create: vi.fn(),
      deleteMany: vi.fn(),
    },
    technicianSpecialization: {
      findFirst: vi.fn(),
      create: vi.fn(),
      deleteMany: vi.fn(),
    },
    user: {
      findFirst: vi.fn(),
      updateMany: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(auth).mockResolvedValue({
      user: {
        id: ADMIN_ID,
        tenantId: TENANT_ID,
        role: 'ADMIN',
        email: 'admin@test.com',
      },
    } as never);
    vi.mocked(getTenantPrisma).mockReturnValue(mockTenantDb as never);
    mockTenantDb.$transaction.mockImplementation(async (cb: (tx: typeof mockTenantDb) => Promise<unknown>) =>
      cb(mockTenantDb)
    );
    mockTenantDb.user.findFirst.mockResolvedValue({ id: TECH_ID });
    mockTenantDb.user.updateMany.mockResolvedValue({ count: 1 });
    mockTenantDb.technicianUnavailability.deleteMany.mockResolvedValue({ count: 1 });
    mockTenantDb.technicianSpecialization.deleteMany.mockResolvedValue({ count: 1 });
  });

  it('should create unavailability successfully', async () => {
    const formData = new FormData();
    formData.append('userId', TECH_ID);
    formData.append('startDate', '2026-01-01');
    formData.append('endDate', '2026-01-05');
    formData.append('reason', 'ON_VACATION');

    mockTenantDb.technicianUnavailability.findFirst.mockResolvedValue(null);
    mockTenantDb.technicianUnavailability.create.mockResolvedValue({ id: '1' });

    const result = await createUnavailability(null, formData);

    expect(result.success).toBe(true);
    expect(mockTenantDb.user.findFirst).toHaveBeenCalledWith({
      where: { id: TECH_ID, tenantId: TENANT_ID },
      select: { id: true },
    });
    expect(mockTenantDb.technicianUnavailability.create).toHaveBeenCalled();
  });

  it('should prevent overlapping absences', async () => {
    const formData = new FormData();
    formData.append('userId', TECH_ID);
    formData.append('startDate', '2026-01-01');
    formData.append('endDate', '2026-01-05');
    formData.append('reason', 'ON_VACATION');

    mockTenantDb.technicianUnavailability.findFirst.mockResolvedValue({ id: 'existing' });

    const result = await createUnavailability(null, formData);

    expect(result.success).toBe(false);
    expect(result.message).toContain('conflicto');
    expect(mockTenantDb.technicianUnavailability.create).not.toHaveBeenCalled();
  });

  it('should validate end date after start date', async () => {
    const formData = new FormData();
    formData.append('startDate', '2026-01-05');
    formData.append('endDate', '2026-01-01');
    formData.append('reason', 'ON_VACATION');

    const result = await createUnavailability(null, formData);

    expect(result.success).toBe(false);
  });

  it('should update user status if absence is active today', async () => {
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);

    const startStr = yesterday.toISOString().split('T')[0] as string;
    const endStr = tomorrow.toISOString().split('T')[0] as string;

    const formData = new FormData();
    formData.append('userId', TECH_ID);
    formData.append('startDate', startStr);
    formData.append('endDate', endStr);
    formData.append('reason', 'SICK_LEAVE');

    mockTenantDb.technicianUnavailability.findFirst.mockResolvedValue(null);
    mockTenantDb.technicianUnavailability.create.mockResolvedValue({ id: '1' });

    const result = await createUnavailability(null, formData);

    expect(result.success).toBe(true);
    expect(mockTenantDb.user.updateMany).toHaveBeenCalledWith({
      where: { id: TECH_ID, tenantId: TENANT_ID },
      data: expect.objectContaining({ status: 'SICK_LEAVE' }),
    });
  });

  it('should delete unavailability and restore status', async () => {
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);

    const formData = new FormData();
    formData.append('id', 'abs-1');

    mockTenantDb.technicianUnavailability.findFirst.mockResolvedValue({
      id: 'abs-1',
      userId: TECH_ID,
      startDate: yesterday,
      endDate: tomorrow,
    });

    const result = await deleteUnavailability(null, formData);

    expect(result.success).toBe(true);
    expect(mockTenantDb.technicianUnavailability.findFirst).toHaveBeenCalledWith({
      where: { id: 'abs-1', user: { tenantId: TENANT_ID } },
    });
    expect(mockTenantDb.technicianUnavailability.deleteMany).toHaveBeenCalledWith({
      where: { id: 'abs-1', user: { tenantId: TENANT_ID } },
    });
    expect(mockTenantDb.user.updateMany).toHaveBeenCalledWith({
      where: { id: TECH_ID, tenantId: TENANT_ID },
      data: expect.objectContaining({ status: 'AVAILABLE', statusReason: null }),
    });
  });

  describe('Security: RBAC & Cross-Tenant Isolation (#94 & #108)', () => {
    it('blocks VIEWER from creating unavailability for self or another user', async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: VIEWER_ID, tenantId: TENANT_ID, role: 'VIEWER', email: 'viewer@test.com' },
      } as never);

      const selfForm = new FormData();
      selfForm.append('userId', VIEWER_ID);
      selfForm.append('startDate', '2026-02-01');
      selfForm.append('endDate', '2026-02-05');
      selfForm.append('reason', 'ON_VACATION');

      const selfRes = await createUnavailability(null, selfForm);
      expect(selfRes.success).toBe(false);
      expect(selfRes.message).toContain('observadores');

      const otherForm = new FormData();
      otherForm.append('userId', TECH_ID);
      otherForm.append('startDate', '2026-02-01');
      otherForm.append('endDate', '2026-02-05');
      otherForm.append('reason', 'ON_VACATION');

      const otherRes = await createUnavailability(null, otherForm);
      expect(otherRes.success).toBe(false);
      expect(otherRes.message).toContain('observadores');

      expect(mockTenantDb.$transaction).not.toHaveBeenCalled();
      expect(mockTenantDb.technicianUnavailability.create).not.toHaveBeenCalled();
    });

    it('blocks VIEWER from deleting unavailability (self or other)', async () => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: VIEWER_ID, tenantId: TENANT_ID, role: 'VIEWER', email: 'viewer@test.com' },
      } as never);

      const formData = new FormData();
      formData.append('id', 'abs-own');

      const res = await deleteUnavailability(null, formData);
      expect(res.success).toBe(false);
      expect(res.message).toContain('observadores');
      expect(mockTenantDb.$transaction).not.toHaveBeenCalled();
      expect(mockTenantDb.technicianUnavailability.deleteMany).not.toHaveBeenCalled();
    });

    it('rejects createUnavailability when target userId belongs to another tenant (tx.user.findFirst returns null)', async () => {
      const foreignUserId = '999e4567-e89b-12d3-a456-426614174999';
      mockTenantDb.user.findFirst.mockResolvedValueOnce(null);

      const formData = new FormData();
      formData.append('userId', foreignUserId);
      formData.append('startDate', '2026-01-01');
      formData.append('endDate', '2026-01-05');
      formData.append('reason', 'ON_VACATION');

      const result = await createUnavailability(null, formData);

      expect(result.success).toBe(false);
      expect(result.message).toBe('Usuario no encontrado en tu organización');
      expect(mockTenantDb.user.findFirst).toHaveBeenCalledWith({
        where: { id: foreignUserId, tenantId: TENANT_ID },
        select: { id: true },
      });
      expect(mockTenantDb.technicianUnavailability.create).not.toHaveBeenCalled();
      expect(mockTenantDb.user.updateMany).not.toHaveBeenCalled();
    });

    it('rejects deleteUnavailability when record belongs to another tenant even as ADMIN', async () => {
      mockTenantDb.technicianUnavailability.findFirst.mockResolvedValueOnce(null);

      const formData = new FormData();
      formData.append('id', 'foreign-abs-1');

      const result = await deleteUnavailability(null, formData);

      expect(result.success).toBe(false);
      expect(result.message).toBe('Registro no encontrado');
      expect(mockTenantDb.technicianUnavailability.findFirst).toHaveBeenCalledWith({
        where: { id: 'foreign-abs-1', user: { tenantId: TENANT_ID } },
      });
      expect(mockTenantDb.technicianUnavailability.deleteMany).not.toHaveBeenCalled();
      expect(mockTenantDb.user.updateMany).not.toHaveBeenCalled();
    });

    it('toggles technician specialization on and off with tenant verification (#108)', async () => {
      mockTenantDb.technicianSpecialization.findFirst.mockResolvedValueOnce(null);
      mockTenantDb.technicianSpecialization.create.mockResolvedValueOnce({ id: 'spec-1' });

      const addRes = await toggleTechnicianSpecialization(TECH_ID, 'LAPTOPS');
      expect(addRes.success).toBe(true);
      expect(mockTenantDb.technicianSpecialization.create).toHaveBeenCalledWith({
        data: { userId: TECH_ID, specialization: 'LAPTOPS' },
      });

      mockTenantDb.technicianSpecialization.findFirst.mockResolvedValueOnce({ id: 'spec-1' });
      const removeRes = await toggleTechnicianSpecialization(TECH_ID, 'LAPTOPS');
      expect(removeRes.success).toBe(true);
      expect(mockTenantDb.technicianSpecialization.deleteMany).toHaveBeenCalledWith({
        where: { id: 'spec-1', user: { tenantId: TENANT_ID } },
      });
    });
  });
});
