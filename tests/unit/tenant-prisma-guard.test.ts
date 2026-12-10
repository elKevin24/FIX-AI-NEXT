/* eslint-disable security/detect-non-literal-fs-filename */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const ALLOWED_RAW_PRISMA_FILES = new Set([
  'src/lib/tenant-prisma.ts',
  'src/lib/system-prisma.ts',
  'src/lib/actions/auth-actions.ts',
  'src/lib/quotation-cron.ts',
  'src/lib/repositories/implementations/prisma-ticket.repository.ts',
  'src/use-cases/audit/AuditUseCases.ts',
  'src/use-cases/tickets/PublicCustomerApprovalUseCase.ts',
  'src/app/api/cron/quotations/route.ts',
  'src/app/api/cron/sla-check/route.ts',
  'src/app/api/cron/maintenance/route.ts',
  'src/app/api/invoices/[id]/pdf/route.tsx',
  'src/app/api/tickets/[id]/pdf/delivery-receipt/route.tsx',
  'src/app/api/tickets/[id]/pdf/half-letter/route.tsx',
  'src/app/api/tickets/[id]/pdf/work-order/route.tsx',
  // SUPER_ADMIN-aware dashboard views with explicit tenant isolation fallback
  'src/app/dashboard/search/page.tsx',
  'src/app/dashboard/users/[id]/edit/page.tsx',
  'src/app/dashboard/tickets/page.tsx',
  'src/app/dashboard/tickets/[id]/print-half-letter/page.tsx',
  'src/app/dashboard/tickets/[id]/ticket80mm/page.tsx',
  'src/app/dashboard/customers/[id]/edit/page.tsx',
  'src/app/dashboard/parts/[id]/edit/page.tsx',
]);

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\./.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('Multi-Tenancy Static Guard: Raw Prisma Imports & Schema Parity (#117)', () => {
  it('blocks unauthorized direct imports of @/lib/prisma in API, dashboard, lib, and use-case layers', () => {
    const root = process.cwd();
    const targetDirs = ['src/app/api', 'src/app/dashboard', 'src/lib', 'src/use-cases'];
    const files = targetDirs.flatMap((d) => collectTsFiles(path.join(root, d)));

    const violations: string[] = [];
    const importRegex = /from\s+['"](@\/lib\/prisma|\.\.?\/prisma)['"]/;

    for (const file of files) {
      const rel = path.relative(root, file).replace(/\\/g, '/');
      if (ALLOWED_RAW_PRISMA_FILES.has(rel)) continue;
      const content = fs.readFileSync(file, 'utf8');
      if (importRegex.test(content)) {
        violations.push(rel);
      }
    }

    expect(violations).toEqual([]);
  });

  it('registers every Prisma model with a tenantId column inside TENANTED_MODELS in tenant-prisma.ts', () => {
    const root = process.cwd();
    const schema = fs.readFileSync(path.join(root, 'prisma', 'schema.prisma'), 'utf8');
    const tenantPrismaSrc = fs.readFileSync(path.join(root, 'src', 'lib', 'tenant-prisma.ts'), 'utf8');

    const modelBlockRegex = /model\s+(\w+)\s*\{([\s\S]*?)\n\}/g;
    const schemaTenantedModels: string[] = [];

    for (const match of schema.matchAll(modelBlockRegex)) {
      const modelName = match[1];
      const body = match[2] ?? '';
      if (modelName && /^\s+tenantId\s+String/m.test(body)) {
        schemaTenantedModels.push(modelName);
      }
    }

    const setBlockMatch = tenantPrismaSrc.match(/const\s+TENANTED_MODELS\s*=\s*new\s+Set\(\[([\s\S]*?)\]\);/);
    expect(setBlockMatch).toBeTruthy();

    const registeredModels = new Set(
      Array.from((setBlockMatch?.[1] ?? '').matchAll(/['"](\w+)['"]/g)).map((m) => m[1] as string)
    );

    const missingModels = schemaTenantedModels.filter((m) => !registeredModels.has(m));
    expect(missingModels).toEqual([]);
  });
});
