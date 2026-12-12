import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Prisma } from '@prisma/client';
import { ITenantSettingsRepository } from '@/lib/repositories';
import {
  decimalToNumber,
  transformSettings,
  GetTenantSettingsUseCase,
  UpdateTenantSettingsUseCase,
  GetTaxRateUseCase,
  GetTenantSettingsForDocumentsUseCase,
  UpdateSLASettingsUseCase,
} from './TenantSettingsUseCases';

type TenantDb = Parameters<typeof GetTenantSettingsUseCase.execute>[1];

function createDb() {
  return {
    tenantSettings: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    tenant: {
      findUnique: vi.fn(),
    },
  };
}

function asDb(db: ReturnType<typeof createDb>): TenantDb {
  return db as unknown as TenantDb;
}

function buildSettings(overrides: Record<string, unknown> = {}) {
  return {
    id: 'settings-1',
    tenantId: 'tenant-1',
    businessName: 'Taller Central',
    businessNIT: '123456-7',
    businessAddress: 'Zona 1',
    businessPhone: '5555-5555',
    businessEmail: 'taller@example.com',
    taxRate: new Prisma.Decimal(12),
    taxName: 'IVA',
    currency: 'GTQ',
    defaultPaymentTerms: 'Contado',
    invoiceFooter: 'Gracias',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-02T00:00:00Z'),
    ...overrides,
  };
}

describe('TenantSettingsUseCases', () => {
  let db: ReturnType<typeof createDb>;

  beforeEach(() => {
    vi.clearAllMocks();
    db = createDb();
  });

  describe('decimal/transform helpers', () => {
    it('converts nullish decimals to 0 and numeric decimals to numbers', () => {
      expect(decimalToNumber(null)).toBe(0);
      expect(decimalToNumber(undefined)).toBe(0);
      expect(decimalToNumber(new Prisma.Decimal('12.50'))).toBe(12.5);
    });

    it('transforms taxRate from Decimal while preserving the remaining fields', () => {
      const settings = buildSettings();

      const result = transformSettings(settings);

      expect(result.taxRate).toBe(12);
      expect(result.businessName).toBe('Taller Central');
      expect(result.tenantId).toBe('tenant-1');
    });
  });

  describe('GetTenantSettingsUseCase', () => {
    it('returns existing settings without creating a new row', async () => {
      const settings = buildSettings();
      db.tenantSettings.findUnique.mockResolvedValue(settings);

      const result = await GetTenantSettingsUseCase.execute('tenant-1', asDb(db));

      expect(result.taxRate).toBe(12);
      expect(db.tenantSettings.create).not.toHaveBeenCalled();
    });

    it('creates default settings from the tenant name when none exist', async () => {
      db.tenantSettings.findUnique.mockResolvedValue(null);
      db.tenant.findUnique.mockResolvedValue({ name: 'Taller Nuevo' });
      db.tenantSettings.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
        buildSettings({ ...data, taxRate: new Prisma.Decimal(Number(data['taxRate'])) })
      );

      const result = await GetTenantSettingsUseCase.execute('tenant-1', asDb(db));

      expect(db.tenantSettings.create).toHaveBeenCalledWith({
        data: {
          tenantId: 'tenant-1',
          businessName: 'Taller Nuevo',
          taxRate: 12,
          taxName: 'IVA',
          currency: 'GTQ',
        },
      });
      expect(result.businessName).toBe('Taller Nuevo');
      expect(result.taxRate).toBe(12);
    });
  });

  describe('UpdateTenantSettingsUseCase', () => {
    it('delegates to an injected repository and transforms the result', async () => {
      const repo: ITenantSettingsRepository = {
        getSettings: vi.fn(),
        updateSettings: vi.fn().mockResolvedValue(buildSettings({ businessName: 'Repo Taller' })),
        getTaxRate: vi.fn(),
      };

      const result = await UpdateTenantSettingsUseCase.execute(
        {
          businessName: 'Repo Taller',
          businessEmail: 'repo@example.com',
          taxRate: 15,
          taxName: 'IVA',
          currency: 'GTQ',
        },
        'tenant-1',
        asDb(db),
        repo
      );

      expect(repo.updateSettings).toHaveBeenCalledWith({
        businessName: 'Repo Taller',
        businessNIT: undefined,
        businessAddress: undefined,
        businessPhone: undefined,
        businessEmail: 'repo@example.com',
        taxRate: 15,
        taxName: 'IVA',
        currency: 'GTQ',
        defaultPaymentTerms: undefined,
        invoiceFooter: undefined,
      });
      expect(result.businessName).toBe('Repo Taller');
      expect(db.tenantSettings.update).not.toHaveBeenCalled();
    });

    it('updates existing settings through the tenant-scoped client', async () => {
      db.tenantSettings.findUnique.mockResolvedValue(buildSettings());
      db.tenantSettings.update.mockResolvedValue(
        buildSettings({ businessName: 'Actualizado', taxRate: new Prisma.Decimal(10) })
      );

      const result = await UpdateTenantSettingsUseCase.execute(
        { businessName: 'Actualizado', businessEmail: '', taxRate: 10 },
        'tenant-1',
        asDb(db)
      );

      expect(db.tenantSettings.update).toHaveBeenCalledWith({
        where: { tenantId: 'tenant-1' },
        data: {
          businessName: 'Actualizado',
          businessNIT: undefined,
          businessAddress: undefined,
          businessPhone: undefined,
          businessEmail: null,
          taxRate: 10,
          taxName: undefined,
          currency: undefined,
          defaultPaymentTerms: undefined,
          invoiceFooter: undefined,
        },
      });
      expect(result.businessName).toBe('Actualizado');
      expect(result.taxRate).toBe(10);
    });

    it('creates settings with fallbacks when none exist', async () => {
      db.tenantSettings.findUnique.mockResolvedValue(null);
      db.tenantSettings.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
        buildSettings({ ...data, taxRate: new Prisma.Decimal(Number(data['taxRate'])) })
      );

      await UpdateTenantSettingsUseCase.execute(
        { businessName: 'Nuevo Taller' },
        'tenant-1',
        asDb(db)
      );

      expect(db.tenantSettings.create).toHaveBeenCalledWith({
        data: {
          tenantId: 'tenant-1',
          businessName: 'Nuevo Taller',
          businessNIT: '',
          businessAddress: '',
          businessPhone: '',
          businessEmail: null,
          taxRate: 0,
          taxName: 'IVA',
          currency: 'GTQ',
          defaultPaymentTerms: '',
          invoiceFooter: '',
        },
      });
    });
  });

  describe('GetTaxRateUseCase', () => {
    it('uses the repository tax rate when one is injected', async () => {
      const repo: ITenantSettingsRepository = {
        getSettings: vi.fn(),
        updateSettings: vi.fn(),
        getTaxRate: vi.fn().mockResolvedValue(16),
      };

      await expect(GetTaxRateUseCase.execute('tenant-1', asDb(db), repo)).resolves.toBe(16);
      expect(db.tenantSettings.findUnique).not.toHaveBeenCalled();
    });

    it('returns the stored tax rate or the 12% default', async () => {
      db.tenantSettings.findUnique.mockResolvedValueOnce({ taxRate: new Prisma.Decimal('15.5') });
      await expect(GetTaxRateUseCase.execute('tenant-1', asDb(db))).resolves.toBe(15.5);

      db.tenantSettings.findUnique.mockResolvedValueOnce(null);
      await expect(GetTaxRateUseCase.execute('tenant-1', asDb(db))).resolves.toBe(12);
    });
  });

  describe('UpdateSLASettingsUseCase', () => {
    it('delegates SLA settings to an injected repository', async () => {
      const repo: ITenantSettingsRepository = {
        getSettings: vi.fn(),
        updateSettings: vi.fn().mockResolvedValue(buildSettings()),
        getTaxRate: vi.fn(),
      };
      const data = {
        slaWarningPercent: 70,
        slaCriticalPercent: 90,
        slaEmailEnabled: true,
        slaInAppEnabled: false,
      };

      await UpdateSLASettingsUseCase.execute(data, 'tenant-1', 'user-1', repo);

      expect(repo.updateSettings).toHaveBeenCalledWith(data);
    });
  });

  describe('GetTenantSettingsForDocumentsUseCase', () => {
    it('merges settings with tenant/document fallbacks', async () => {
      db.tenantSettings.findUnique.mockResolvedValue(
        buildSettings({ businessName: null, businessNIT: null, taxRate: new Prisma.Decimal(9) })
      );
      db.tenant.findUnique.mockResolvedValue({ name: 'Taller Desde Tenant' });

      const result = await GetTenantSettingsForDocumentsUseCase.execute('tenant-1', asDb(db));

      expect(result.businessName).toBe('Taller Desde Tenant');
      expect(result.businessNIT).toBeNull();
      expect(result.taxRate).toBe(9);
      expect(result.taxName).toBe('IVA');
      expect(result.currency).toBe('GTQ');
    });

    it('falls back to "Sin nombre" when neither settings nor tenant exist', async () => {
      db.tenantSettings.findUnique.mockResolvedValue(null);
      db.tenant.findUnique.mockResolvedValue(null);

      await expect(
        GetTenantSettingsForDocumentsUseCase.execute('tenant-1', asDb(db))
      ).resolves.toEqual({
        businessName: 'Sin nombre',
        businessNIT: null,
        businessAddress: null,
        businessPhone: null,
        businessEmail: null,
        taxRate: 12,
        taxName: 'IVA',
        currency: 'GTQ',
        invoiceFooter: null,
      });
    });
  });
});
