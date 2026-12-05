import 'server-only';
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import {
    GetTenantSettingsUseCase,
    GetTaxRateUseCase,
    GetTenantSettingsForDocumentsUseCase,
} from '@/use-cases/tenant-settings';

function createTenantCache<TArgs extends unknown[], TResult>(
    fn: (...args: TArgs) => Promise<TResult>,
    keyPrefix: string,
    tags: (args: TArgs) => string[],
    revalidate = 300
) {
    return cache(async (...args: TArgs): Promise<TResult> => {
        if (process.env['VITEST'] || process.env['NODE_ENV'] === 'test') {
            return fn(...args);
        }
        const tenantKey = String(args[0] ?? 'unknown');
        const cachedFn = unstable_cache(
            fn,
            [keyPrefix, tenantKey],
            {
                revalidate,
                tags: tags(args),
            }
        );
        return cachedFn(...args);
    });
}

export const getCachedTenantSettings = createTenantCache(
    async (tenantId: string, userId?: string) => {
        const db = getTenantPrisma(tenantId, userId);
        return GetTenantSettingsUseCase.execute(tenantId, db);
    },
    'tenant-settings',
    ([tenantId]) => ['tenant-settings', `tenant-settings:${tenantId}`],
    300
);

export const getCachedTenantTaxRate = createTenantCache(
    async (tenantId: string, userId?: string) => {
        const db = getTenantPrisma(tenantId, userId);
        return GetTaxRateUseCase.execute(tenantId, db);
    },
    'tenant-tax-rate',
    ([tenantId]) => ['tenant-settings', `tenant-settings:${tenantId}`],
    300
);

export const getCachedTenantSettingsForDocuments = createTenantCache(
    async (tenantId: string, userId?: string) => {
        const db = getTenantPrisma(tenantId, userId);
        return GetTenantSettingsForDocumentsUseCase.execute(tenantId, db);
    },
    'tenant-document-settings',
    ([tenantId]) => ['tenant-settings', `tenant-settings:${tenantId}`],
    300
);
