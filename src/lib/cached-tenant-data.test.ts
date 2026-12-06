import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const {
    mockUnstableCache,
    mockGetTenantPrisma,
    mockGetTenantSettingsExecute,
    mockGetTaxRateExecute,
    mockGetTenantSettingsForDocumentsExecute,
} = vi.hoisted(() => ({
    mockUnstableCache: vi.fn(
        <T extends (tenantId: string) => Promise<unknown>>(
            fn: T,
            _keyParts?: string[],
            _options?: { revalidate?: number | false; tags?: string[] }
        ): T => {
            const wrapped = (async (tenantId: string) => fn(tenantId)) as T;
            return wrapped;
        }
    ),
    mockGetTenantPrisma: vi.fn((tenantId: string) => ({ __tenantId: tenantId })),
    mockGetTenantSettingsExecute: vi.fn(async (tenantId: string) => ({
        id: `settings-${tenantId}`,
        tenantId,
        businessName: `Taller ${tenantId}`,
        businessNIT: 'CF',
        businessAddress: 'Ciudad',
        businessPhone: '5555-5555',
        businessEmail: 'info@taller.test',
        taxRate: 12,
        taxName: 'IVA',
        currency: 'GTQ',
        defaultPaymentTerms: null,
        invoiceFooter: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    })),
    mockGetTaxRateExecute: vi.fn(async () => 12),
    mockGetTenantSettingsForDocumentsExecute: vi.fn(async (tenantId: string) => ({
        businessName: `Taller ${tenantId}`,
        businessNIT: 'CF',
        businessAddress: 'Ciudad',
        businessPhone: '5555-5555',
        businessEmail: 'info@taller.test',
        taxRate: 12,
        taxName: 'IVA',
        currency: 'GTQ',
        invoiceFooter: null,
    })),
}));

vi.mock('next/cache', () => ({
    unstable_cache: mockUnstableCache,
}));

vi.mock('@/lib/tenant-prisma', () => ({
    getTenantPrisma: mockGetTenantPrisma,
}));

vi.mock('@/use-cases/tenant-settings', () => ({
    GetTenantSettingsUseCase: {
        execute: mockGetTenantSettingsExecute,
    },
    GetTaxRateUseCase: {
        execute: mockGetTaxRateExecute,
    },
    GetTenantSettingsForDocumentsUseCase: {
        execute: mockGetTenantSettingsForDocumentsExecute,
    },
}));

async function loadCachedTenantData() {
    vi.resetModules();
    return import('./cached-tenant-data');
}

describe('cached-tenant-data', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('reuses unstable_cache wrapper for the same tenantId and keys by [keyPrefix, tenantId] without userId', async () => {
        vi.stubEnv('VITEST', '');
        vi.stubEnv('NODE_ENV', 'production');

        const {
            getCachedTenantSettings,
            getCachedTenantTaxRate,
            getCachedTenantSettingsForDocuments,
        } = await loadCachedTenantData();

        const first = await getCachedTenantSettings('tenant-1');
        const second = await getCachedTenantSettings('tenant-1');

        expect(first.tenantId).toBe('tenant-1');
        expect(second.tenantId).toBe('tenant-1');
        expect(mockUnstableCache).toHaveBeenCalledTimes(1);
        expect(mockUnstableCache).toHaveBeenCalledWith(
            expect.any(Function),
            ['tenant-settings', 'tenant-1'],
            {
                revalidate: 300,
                tags: ['tenant-settings', 'tenant-settings:tenant-1'],
            }
        );

        await getCachedTenantTaxRate('tenant-1');
        await getCachedTenantTaxRate('tenant-1');
        expect(mockUnstableCache).toHaveBeenCalledTimes(2);
        expect(mockUnstableCache).toHaveBeenNthCalledWith(
            2,
            expect.any(Function),
            ['tenant-tax-rate', 'tenant-1'],
            {
                revalidate: 300,
                tags: ['tenant-settings', 'tenant-settings:tenant-1'],
            }
        );

        await getCachedTenantSettingsForDocuments('tenant-1');
        await getCachedTenantSettingsForDocuments('tenant-1');
        expect(mockUnstableCache).toHaveBeenCalledTimes(3);
        expect(mockUnstableCache).toHaveBeenNthCalledWith(
            3,
            expect.any(Function),
            ['tenant-document-settings', 'tenant-1'],
            {
                revalidate: 300,
                tags: ['tenant-settings', 'tenant-settings:tenant-1'],
            }
        );
    });

    it('creates separate unstable_cache wrappers per tenantId without cross-tenant sharing', async () => {
        vi.stubEnv('VITEST', '');
        vi.stubEnv('NODE_ENV', 'production');

        const { getCachedTenantSettings } = await loadCachedTenantData();

        await getCachedTenantSettings('tenant-a');
        await getCachedTenantSettings('tenant-b');
        await getCachedTenantSettings('tenant-a');

        expect(mockUnstableCache).toHaveBeenCalledTimes(2);
        expect(mockUnstableCache).toHaveBeenNthCalledWith(
            1,
            expect.any(Function),
            ['tenant-settings', 'tenant-a'],
            {
                revalidate: 300,
                tags: ['tenant-settings', 'tenant-settings:tenant-a'],
            }
        );
        expect(mockUnstableCache).toHaveBeenNthCalledWith(
            2,
            expect.any(Function),
            ['tenant-settings', 'tenant-b'],
            {
                revalidate: 300,
                tags: ['tenant-settings', 'tenant-settings:tenant-b'],
            }
        );
    });

    it('calls getTenantPrisma with only tenantId (no userId) across all cached loaders', async () => {
        vi.stubEnv('VITEST', '');
        vi.stubEnv('NODE_ENV', 'production');

        const {
            getCachedTenantSettings,
            getCachedTenantTaxRate,
            getCachedTenantSettingsForDocuments,
        } = await loadCachedTenantData();

        await getCachedTenantSettings('tenant-xyz');
        await getCachedTenantTaxRate('tenant-xyz');
        await getCachedTenantSettingsForDocuments('tenant-xyz');

        expect(mockGetTenantPrisma).toHaveBeenCalledTimes(3);
        for (const call of mockGetTenantPrisma.mock.calls) {
            expect(call).toEqual(['tenant-xyz']);
            expect(call).toHaveLength(1);
        }

        expect(mockGetTenantSettingsExecute).toHaveBeenCalledWith(
            'tenant-xyz',
            { __tenantId: 'tenant-xyz' }
        );
        expect(mockGetTaxRateExecute).toHaveBeenCalledWith(
            'tenant-xyz',
            { __tenantId: 'tenant-xyz' }
        );
        expect(mockGetTenantSettingsForDocumentsExecute).toHaveBeenCalledWith(
            'tenant-xyz',
            { __tenantId: 'tenant-xyz' }
        );
    });

    it('throws on empty or whitespace-only tenantId before inserting into wrapper map or calling unstable_cache', async () => {
        vi.stubEnv('VITEST', '');
        vi.stubEnv('NODE_ENV', 'production');

        const {
            getCachedTenantSettings,
            getCachedTenantTaxRate,
            getCachedTenantSettingsForDocuments,
        } = await loadCachedTenantData();

        await expect(getCachedTenantSettings('')).rejects.toThrow('tenantId');
        await expect(getCachedTenantTaxRate('')).rejects.toThrow('tenantId');
        await expect(getCachedTenantSettingsForDocuments('')).rejects.toThrow('tenantId');
        await expect(getCachedTenantSettings('   ')).rejects.toThrow('tenantId');
        await expect(getCachedTenantTaxRate('\t\n')).rejects.toThrow('tenantId');
        await expect(getCachedTenantSettingsForDocuments('   ')).rejects.toThrow('tenantId');

        expect(mockUnstableCache).not.toHaveBeenCalled();
        expect(mockGetTenantPrisma).not.toHaveBeenCalled();
    });

    it('preserves per-tenant keyParts and tags across concurrent high-cardinality calls and eviction/re-creation', async () => {
        vi.stubEnv('VITEST', '');
        vi.stubEnv('NODE_ENV', 'production');

        const { getCachedTenantSettings, MAX_CACHE_WRAPPERS } = await loadCachedTenantData();

        const totalTenants = MAX_CACHE_WRAPPERS + 250;
        const results = await Promise.all(
            Array.from({ length: totalTenants }, (_, i) => getCachedTenantSettings(`concurrent-tenant-${i}`))
        );

        expect(results).toHaveLength(totalTenants);
        expect(results[0]?.tenantId).toBe('concurrent-tenant-0');
        expect(results[totalTenants - 1]?.tenantId).toBe(`concurrent-tenant-${totalTenants - 1}`);
        expect(mockUnstableCache).toHaveBeenCalledTimes(totalTenants);

        // Evicted earliest tenant recreated with identical isolated keyParts and tags
        const recreated = await getCachedTenantSettings('concurrent-tenant-0');
        expect(recreated.tenantId).toBe('concurrent-tenant-0');
        expect(mockUnstableCache).toHaveBeenCalledTimes(totalTenants + 1);
        expect(mockUnstableCache).toHaveBeenLastCalledWith(
            expect.any(Function),
            ['tenant-settings', 'concurrent-tenant-0'],
            {
                revalidate: 300,
                tags: ['tenant-settings', 'tenant-settings:concurrent-tenant-0'],
            }
        );
    });

    it('evicts oldest wrapper when exceeding MAX_CACHE_WRAPPERS without unbounded growth', async () => {
        vi.stubEnv('VITEST', '');
        vi.stubEnv('NODE_ENV', 'production');

        const { getCachedTenantSettings, MAX_CACHE_WRAPPERS } = await loadCachedTenantData();

        expect(MAX_CACHE_WRAPPERS).toBe(1000);

        for (let i = 0; i < MAX_CACHE_WRAPPERS; i++) {
            await getCachedTenantSettings(`tenant-${i}`);
        }
        expect(mockUnstableCache).toHaveBeenCalledTimes(MAX_CACHE_WRAPPERS);

        // Touch tenant-0 so it becomes most-recently-used; tenant-1 is now oldest
        await getCachedTenantSettings('tenant-0');
        expect(mockUnstableCache).toHaveBeenCalledTimes(MAX_CACHE_WRAPPERS);

        // Adding one more tenant evicts tenant-1
        await getCachedTenantSettings(`tenant-${MAX_CACHE_WRAPPERS}`);
        expect(mockUnstableCache).toHaveBeenCalledTimes(MAX_CACHE_WRAPPERS + 1);

        // tenant-0 is still cached in wrapper map (no new unstable_cache call)
        await getCachedTenantSettings('tenant-0');
        expect(mockUnstableCache).toHaveBeenCalledTimes(MAX_CACHE_WRAPPERS + 1);

        // tenant-1 was evicted, so calling it again creates a new wrapper
        await getCachedTenantSettings('tenant-1');
        expect(mockUnstableCache).toHaveBeenCalledTimes(MAX_CACHE_WRAPPERS + 2);
    });

    it('bypasses unstable_cache when VITEST or NODE_ENV=test is active at call time', async () => {
        const { getCachedTenantSettings } = await loadCachedTenantData();

        const res = await getCachedTenantSettings('tenant-test');
        expect(res.tenantId).toBe('tenant-test');
        expect(mockUnstableCache).not.toHaveBeenCalled();
        expect(mockGetTenantPrisma).toHaveBeenCalledWith('tenant-test');
    });
});
