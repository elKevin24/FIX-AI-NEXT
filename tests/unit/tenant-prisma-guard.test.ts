/* eslint-disable security/detect-non-literal-fs-filename */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const ALLOWED_RAW_PRISMA_FILES = new Set([
  'src/lib/tenant-prisma.ts',
  'src/lib/system-prisma.ts',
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

describe('Multi-Tenancy Static Guard: Raw Prisma Imports & Schema Parity (#117, #88)', () => {
  it('blocks unauthorized direct imports of @/lib/prisma in API, dashboard, lib, and use-case layers', () => {
    const root = process.cwd();
    const targetDirs = ['src/app/api', 'src/app/(app)/dashboard', 'src/lib', 'src/use-cases'];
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

  it('covers every tenant-scoped table (including *_sequences) in physical RLS migrations', () => {
    const root = process.cwd();
    const schema = fs.readFileSync(path.join(root, 'prisma', 'schema.prisma'), 'utf8');
    const ola6Sql = fs.readFileSync(
      path.join(root, 'prisma', 'migrations', '20261209063000_ola6_neon_rls_policies', 'migration.sql'),
      'utf8'
    );
    const failClosedSql = fs.readFileSync(
      path.join(root, 'prisma', 'migrations', '20261213000000_rls_fail_closed_and_sequences', 'migration.sql'),
      'utf8'
    );
    const combinedSql = `${ola6Sql}\n${failClosedSql}`;

    const modelBlockRegex = /model\s+(\w+)\s*\{([\s\S]*?)\n\}/g;
    const mappedTenantedTables: string[] = [];

    for (const match of schema.matchAll(modelBlockRegex)) {
      const body = match[2] ?? '';
      if (!/^\s+tenantId\s+String/m.test(body)) continue;
      const mapMatch = body.match(/@@map\(["'](\w+)["']\)/);
      if (mapMatch?.[1]) {
        mappedTenantedTables.push(mapMatch[1]);
      }
    }

    const missingRls = mappedTenantedTables.filter((tbl) => !combinedSql.includes(`'${tbl}'`));
    expect(missingRls).toEqual([]);
    expect(failClosedSql).not.toContain("NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL");
  });
});
