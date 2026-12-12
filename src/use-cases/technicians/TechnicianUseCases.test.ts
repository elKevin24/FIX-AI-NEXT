import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  CreateUnavailabilityUseCase,
  DeleteUnavailabilityUseCase,
  ToggleTechnicianSpecializationUseCase,
} from './TechnicianUseCases';

function makeDb() {
  const tx = {
    user: {
      findFirst: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    technicianUnavailability: {
      findFirst: vi.fn(),
      create: vi.fn().mockResolvedValue({ id: 'abs-1' }),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    technicianSpecialization: {
      findFirst: vi.fn(),
      create: vi.fn().mockResolvedValue({ id: 'spec-1' }),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };

  const db = {
    ...tx,
    $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
  };

  return { db: db as never, tx };
}

const TENANT_ID = 'tenant-1';
const ACTOR_ID = 'user-admin';
const TECH_ID = 'user-tech';

describe('TechnicianUseCases', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('CreateUnavailabilityUseCase', () => {
    it('does not touch the technician status when the absence starts in the future', async () => {
      const { db, tx } = makeDb();
      tx.user.findFirst.mockResolvedValueOnce({ id: TECH_ID });
      tx.technicianUnavailability.findFirst.mockResolvedValueOnce(null);
      const startDate = new Date(Date.now() + 7 * 24 * 3600 * 1000);
      const endDate = new Date(Date.now() + 10 * 24 * 3600 * 1000);

      const result = await CreateUnavailabilityUseCase.execute(
        {
          tenantId: TENANT_ID,
          actorId: ACTOR_ID,
          userId: TECH_ID,
          startDate,
          endDate,
          reason: 'ON_VACATION',
          notes: 'Viaje',
        },
        db
      );

      expect(result).toEqual({ success: true, message: 'Ausencia registrada correctamente' });
      expect(tx.technicianUnavailability.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: TECH_ID,
          tenantId: TENANT_ID,
          reason: 'ON_VACATION',
          notes: 'Viaje',
          isActive: true,
        }),
      });
      expect(tx.user.updateMany).not.toHaveBeenCalled();
    });

    it('stores notes as statusReason when the absence is active today', async () => {
      const { db, tx } = makeDb();
      tx.user.findFirst.mockResolvedValueOnce({ id: TECH_ID });
      tx.technicianUnavailability.findFirst.mockResolvedValueOnce(null);

      await CreateUnavailabilityUseCase.execute(
        {
          tenantId: TENANT_ID,
          actorId: ACTOR_ID,
          userId: TECH_ID,
          startDate: new Date(Date.now() - 3600 * 1000),
          endDate: new Date(Date.now() + 3600 * 1000),
          reason: 'SICK_LEAVE',
          notes: 'Gripe',
        },
        db
      );

      expect(tx.user.updateMany).toHaveBeenCalledWith({
        where: { id: TECH_ID, tenantId: TENANT_ID },
        data: { status: 'SICK_LEAVE', statusReason: 'Gripe' },
      });
    });
  });

  describe('DeleteUnavailabilityUseCase', () => {
    it('blocks a non-manager from deleting another user’s absence', async () => {
      const { db, tx } = makeDb();
      tx.technicianUnavailability.findFirst.mockResolvedValueOnce({
        id: 'abs-1',
        userId: TECH_ID,
        startDate: new Date(Date.now() - 3600 * 1000),
        endDate: new Date(Date.now() + 3600 * 1000),
      });

      const result = await DeleteUnavailabilityUseCase.execute(
        {
          tenantId: TENANT_ID,
          actorId: 'other-tech',
          actorRole: 'TECHNICIAN',
          unavailabilityId: 'abs-1',
        },
        db
      );

      expect(result).toEqual({ success: false, message: 'No autorizado', userId: null });
      expect(tx.technicianUnavailability.deleteMany).not.toHaveBeenCalled();
      expect(tx.user.updateMany).not.toHaveBeenCalled();
    });

    it('reports not found when the record disappears before deletion', async () => {
      const { db, tx } = makeDb();
      tx.technicianUnavailability.findFirst.mockResolvedValueOnce({
        id: 'abs-1',
        userId: TECH_ID,
        startDate: new Date(Date.now() - 3600 * 1000),
        endDate: new Date(Date.now() + 3600 * 1000),
      });
      tx.technicianUnavailability.deleteMany.mockResolvedValueOnce({ count: 0 });

      const result = await DeleteUnavailabilityUseCase.execute(
        {
          tenantId: TENANT_ID,
          actorId: ACTOR_ID,
          actorRole: 'ADMIN',
          unavailabilityId: 'abs-1',
        },
        db
      );

      expect(result).toEqual({ success: false, message: 'Registro no encontrado', userId: null });
      expect(tx.user.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('ToggleTechnicianSpecializationUseCase', () => {
    it('rejects users outside the tenant before touching specializations', async () => {
      const { db, tx } = makeDb();
      tx.user.findFirst.mockResolvedValueOnce(null);

      const result = await ToggleTechnicianSpecializationUseCase.execute(
        {
          tenantId: TENANT_ID,
          actorId: ACTOR_ID,
          userId: 'foreign-tech',
          specialization: 'LAPTOPS',
        },
        db
      );

      expect(result).toEqual({
        success: false,
        message: 'Técnico no encontrado en tu organización.',
      });
      expect(tx.technicianSpecialization.findFirst).not.toHaveBeenCalled();
      expect(tx.technicianSpecialization.create).not.toHaveBeenCalled();
    });
  });
});
