import 'server-only';
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import {
    GetTenantSettingsUseCase,
    GetTaxRateUseCase,
    GetTenantSettingsForDocumentsUseCase,
} from '@/use-cases/tenant-settings';

export const MAX_CACHE_WRAPPERS = 1000;

function createTenantCache<TResult>(
    fn: (tenantId: string) => Promise<TResult>,
    keyPrefix: string,
    revalidate = 300
): (tenantId: string) => Promise<TResult> {
    const cachedFns = new Map<string, (tenantId: string) => Promise<TResult>>();

    function getOrCreateCachedFn(tenantId: string): (tenantId: string) => Promise<TResult> {
        if (!tenantId || !tenantId.trim()) {
            throw new Error('tenantId is required for tenant cache');
        }

        const existing = cachedFns.get(tenantId);
        if (existing) {
            cachedFns.delete(tenantId);
            cachedFns.set(tenantId, existing);
            return existing;
        }

        if (cachedFns.size >= MAX_CACHE_WRAPPERS) {
            const oldestKey = cachedFns.keys().next().value;
            if (oldestKey !== undefined) {
                cachedFns.delete(oldestKey);
            }
        }

        const cachedFn = unstable_cache(
            fn,
            [keyPrefix, tenantId],
            {
                revalidate,
                tags: ['tenant-settings', `tenant-settings:${tenantId}`],
            }
        );
        cachedFns.set(tenantId, cachedFn);
        return cachedFn;
    }

    return cache(async (tenantId: string): Promise<TResult> => {
        if (!tenantId || !tenantId.trim()) {
            throw new Error('tenantId is required for tenant cache');
        }
        if (Boolean(process.env['VITEST'] || process.env['NODE_ENV'] === 'test')) {
            return fn(tenantId);
        }
        return getOrCreateCachedFn(tenantId)(tenantId);
    });
}

export const getCachedTenantSettings = createTenantCache(
    async (tenantId: string) => {
        const db = getTenantPrisma(tenantId);
        return GetTenantSettingsUseCase.execute(tenantId, db);
    },
    'tenant-settings',
    300
);

export const getCachedTenantTaxRate = createTenantCache(
    async (tenantId: string) => {
        const db = getTenantPrisma(tenantId);
        return GetTaxRateUseCase.execute(tenantId, db);
    },
    'tenant-tax-rate',
    300
);

export const getCachedTenantSettingsForDocuments = createTenantCache(
    async (tenantId: string) => {
        const db = getTenantPrisma(tenantId);
        return GetTenantSettingsForDocumentsUseCase.execute(tenantId, db);
    },
    'tenant-document-settings',
    300
);
