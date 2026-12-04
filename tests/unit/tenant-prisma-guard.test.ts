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
  'src/app/api/invoices/[id]/pdf/route.tsx',
  'src/app/api/tickets/[id]/pdf/delivery-receipt/route.tsx',
  'src/app/api/tickets/[id]/pdf/half-letter/route.tsx',
  'src/app/api/tickets/[id]/pdf/work-order/route.tsx',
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

describe('Multi-Tenancy Static Guard: Raw Prisma Imports', () => {
  it('blocks unauthorized direct imports of @/lib/prisma in API, lib, and use-case layers', () => {
    const root = process.cwd();
    const targetDirs = ['src/app/api', 'src/lib', 'src/use-cases'];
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
});
