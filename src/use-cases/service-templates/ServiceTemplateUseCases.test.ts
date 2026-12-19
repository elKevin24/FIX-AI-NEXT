import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ToggleServiceTemplateStatusUseCase,
  DeleteServiceTemplateUseCase,
} from './ServiceTemplateUseCases';
import type { ServiceTemplate } from '@prisma/client';
import type { IServiceTemplateRepository } from '@/lib/repositories';

describe('ServiceTemplateUseCases (#114, #116)', () => {
  const tenantId = 'tenant-1';
  const userId = 'user-1';

  const mockRepo: IServiceTemplateRepository = {
    findById: vi.fn(),
    findByIdWithParts: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    count: vi.fn(),
  };

  const mockDb: any = {
    serviceTemplate: {
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('ToggleServiceTemplateStatusUseCase', () => {
    it('toggles status using injected IServiceTemplateRepository', async () => {
      vi.mocked(mockRepo.findById).mockResolvedValueOnce({
        id: 'tpl-1',
        tenantId,
        isActive: true,
      } as ServiceTemplate);
      vi.mocked(mockRepo.update).mockResolvedValueOnce({
        id: 'tpl-1',
        isActive: false,
      } as ServiceTemplate);

      const res = await ToggleServiceTemplateStatusUseCase.execute(
        'tpl-1',
        false,
        tenantId,
        userId,
        mockDb,
        mockRepo
      );

      expect(res.isActive).toBe(false);
      expect(mockRepo.findById).toHaveBeenCalledWith('tpl-1');
      expect(mockRepo.update).toHaveBeenCalledWith('tpl-1', { isActive: false }, userId);
    });

    it('rejects toggling a template from another tenant', async () => {
      vi.mocked(mockRepo.findById).mockResolvedValueOnce({
        id: 'tpl-other',
        tenantId: 'tenant-other',
        isActive: true,
      } as ServiceTemplate);

      await expect(
        ToggleServiceTemplateStatusUseCase.execute('tpl-other', false, tenantId, userId, mockDb, mockRepo)
      ).rejects.toThrow('Plantilla no encontrada');
      expect(mockRepo.update).not.toHaveBeenCalled();
    });
  });

  describe('DeleteServiceTemplateUseCase (#116)', () => {
    it('blocks deletion when template has associated tickets', async () => {
      mockDb.serviceTemplate.findUnique.mockResolvedValueOnce({
        id: 'tpl-1',
        tenantId,
        _count: { tickets: 2, usages: 0 },
      });

      await expect(
        DeleteServiceTemplateUseCase.execute('tpl-1', tenantId, mockDb, mockRepo)
      ).rejects.toThrow('tiene 2 tickets asociados');
      expect(mockRepo.delete).not.toHaveBeenCalled();
    });

    it('blocks deletion when template has TicketService usages', async () => {
      mockDb.serviceTemplate.findUnique.mockResolvedValueOnce({
        id: 'tpl-1',
        tenantId,
        _count: { tickets: 0, usages: 3 },
      });

      await expect(
        DeleteServiceTemplateUseCase.execute('tpl-1', tenantId, mockDb, mockRepo)
      ).rejects.toThrow('tiene 3 servicio(s) facturados/registrados');
      expect(mockRepo.delete).not.toHaveBeenCalled();
    });

    it('deletes cleanly via injected repository when no tickets or usages exist', async () => {
      mockDb.serviceTemplate.findUnique.mockResolvedValueOnce({
        id: 'tpl-1',
        tenantId,
        _count: { tickets: 0, usages: 0 },
      });
      vi.mocked(mockRepo.delete).mockResolvedValueOnce({ id: 'tpl-1' } as ServiceTemplate);

      const result = await DeleteServiceTemplateUseCase.execute('tpl-1', tenantId, mockDb, mockRepo);

      expect(result).toEqual({ success: true });
      expect(mockRepo.delete).toHaveBeenCalledWith('tpl-1');
    });
  });
});
