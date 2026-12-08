import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/auth', () => ({ auth: vi.fn() }));vi.mock('@/auth', () => ({
  auth: vi.fn(),
}));
vi.mock('./tenant-prisma', () => ({
  getTenantPrisma: vi.fn(),
}));

import { auth } from '@/auth';

import {
  calculateEstimatedDate,
  getPartStockStatus,
  calculateTemplateCost,
  formatCurrency,
  CATEGORY_CONFIG,
  getCategoryConfig,
} from './template-utils';
import { validateTemplateStock } from './service-template-actions';
import { auth } from '@/auth';
import { getTenantPrisma } from './tenant-prisma';

describe('template-utils', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('calculateEstimatedDate', () => {
    it('returns null when durationMinutes is null', () => {
      expect(calculateEstimatedDate(null)).toBeNull();
    });

    it('adds the correct number of hours for a duration in minutes', () => {
      const now = new Date();
      const result = calculateEstimatedDate(120);
      expect(result).not.toBeNull();
      if (result) {
        const diffMs = result.getTime() - now.getTime();
        expect(diffMs).toBeGreaterThanOrEqual(2 * 60 * 60 * 1000 - 1000);
        expect(diffMs).toBeLessThanOrEqual(2 * 60 * 60 * 1000 + 1000);
      }
    });
  });

  describe('getPartStockStatus', () => {
    it('returns insufficient when available is less than required', () => {
      expect(getPartStockStatus(2, 3)).toBe('insufficient');
    });

    it('returns low when available minus required is below minStock', () => {
      expect(getPartStockStatus(12, 5, 10)).toBe('low');
    });

    it('returns sufficient when stock exceeds the threshold', () => {
      expect(getPartStockStatus(30, 10)).toBe('sufficient');
    });
  });

  describe('calculateTemplateCost', () => {
    it('calculates labor, parts, tax and total correctly', () => {
      const result = calculateTemplateCost(100, [
        { price: 20, quantity: 2 },
        { price: 10, quantity: 3 },
      ]);

      expect(result.laborCost).toBe(100);
      expect(result.partsCost).toBe(70);
      expect(result.subtotal).toBe(170);
      expect(result.tax).toBeCloseTo(20.4);
      expect(result.total).toBeCloseTo(190.4);
    });

    it('treats null labor cost as zero', () => {
      const result = calculateTemplateCost(null, [{ price: 50, quantity: 1 }]);
      expect(result.laborCost).toBe(0);
      expect(result.partsCost).toBe(50);
      expect(result.subtotal).toBe(50);
      expect(result.tax).toBe(6);
      expect(result.total).toBe(56);
    });
  });

  describe('formatCurrency', () => {
    it('formats numeric amounts as Guatemalan Quetzales', () => {
      expect(formatCurrency(450)).toBe('Q450.00');
      expect(formatCurrency(12.3)).toBe('Q12.30');
    });
  });

  describe('getCategoryConfig', () => {
    it('returns the configured category for a valid key', () => {
      expect(getCategoryConfig('REPAIR')).toEqual(CATEGORY_CONFIG.REPAIR);
    });

    it('falls back to MAINTENANCE for an unknown category', () => {
      expect(getCategoryConfig('UNKNOWN' as any)).toEqual(CATEGORY_CONFIG.MAINTENANCE);
    });
  });

  describe('validateTemplateStock', () => {
    beforeEach(() => {
      (auth as any).mockResolvedValue({ user: { id: 'user-1', tenantId: 'tenant-1', role: 'ADMIN' } });
    });

    it('rejects unauthenticated requests', async () => {
      (auth as any).mockResolvedValueOnce(null);
      await expect(validateTemplateStock('template-1', 'tenant-1')).rejects.toThrow('No autorizado');
    });

    it('rejects cross-tenant requests', async () => {
      await expect(validateTemplateStock('template-1', 'other-tenant')).rejects.toThrow('No autorizado');    const validTemplateId = '11111111-1111-4111-8111-111111111111';

    beforeEach(() => {
      vi.mocked(auth).mockResolvedValue({
        user: { id: 'user-1', tenantId: 'tenant-1', role: 'ADMIN' },
      } as never);
    });

    it('rejects unauthenticated callers with No autorizado', async () => {
      vi.mocked(auth).mockResolvedValueOnce(null as never);

      await expect(validateTemplateStock(validTemplateId)).rejects.toThrow('No autorizado');
      expect(getTenantPrisma).not.toHaveBeenCalled();
    });

    it('rejects non-UUID templateId via Zod validation', async () => {
      const findUnique = vi.fn();
      vi.mocked(getTenantPrisma).mockReturnValue({
        serviceTemplate: { findUnique },
      } as never);

      await expect(validateTemplateStock('template-1')).rejects.toThrow('Error de validación');
      expect(findUnique).not.toHaveBeenCalled();
    });

    it('returns invalid when template is not found', async () => {
      vi.mocked(getTenantPrisma).mockReturnValue({
        serviceTemplate: {
          findUnique: vi.fn().mockResolvedValue(null),
        },
      } as never);

      const result = await validateTemplateStock(validTemplateId);
      expect(result).toEqual({ valid: false, missingParts: [] });
      expect(getTenantPrisma).toHaveBeenCalledWith('tenant-1', 'user-1');
    });

    it('returns valid when all required parts have sufficient stock', async () => {
      vi.mocked(getTenantPrisma).mockReturnValue({
        serviceTemplate: {
          findUnique: vi.fn().mockResolvedValue({
            defaultParts: [
              {
                partId: 'p1',
                quantity: 2,
                part: { id: 'p1', name: 'Part 1', quantity: 10 },
              },
            ],
          }),
        },
      } as never);

      const result = await validateTemplateStock(validTemplateId);
      expect(result).toEqual({ valid: true, missingParts: [] });
      expect(getTenantPrisma).toHaveBeenCalledWith('tenant-1', 'user-1');
    });

    it('returns missing parts when stock is insufficient', async () => {
      vi.mocked(getTenantPrisma).mockReturnValue({
        serviceTemplate: {
          findUnique: vi.fn().mockResolvedValue({
            defaultParts: [
              {
                partId: 'p2',
                quantity: 5,
                part: { id: 'p2', name: 'Part 2', quantity: 3 },
              },
            ],
          }),
        },
      } as never);

      const result = await validateTemplateStock(validTemplateId);
      expect(result).toEqual({
        valid: false,
        missingParts: [
          {
            partId: 'p2',
            partName: 'Part 2',
            required: 5,
            available: 3,
          },
        ],
      });
      expect(getTenantPrisma).toHaveBeenCalledWith('tenant-1', 'user-1');
    });
  });
});
