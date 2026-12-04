## Summary

<!-- Briefly describe what this PR changes and why. -->

## Related Issue

<!-- Link the related issue, e.g. Closes #123 -->
Closes #

## Type of Change

- [ ] `feat`: New feature
- [ ] `fix`: Bug fix
- [ ] `refactor`: Code refactoring (no functional change)
- [ ] `security`: Security hardening
- [ ] `docs`: Documentation update
- [ ] `chore`: Build, CI, or dependency maintenance

## Mandatory Security & Architecture Checklist

- [ ] **Multi-Tenancy:** All tenant-scoped database reads/writes use `getTenantPrisma(tenantId, userId)` (no raw `prisma.<model>.*` bypasses in tenant logic).
- [ ] **Validation:** All Server Actions and API route inputs are validated with Zod schemas in `src/lib/schemas.ts` (`safeParse`).
- [ ] **RBAC & Auth:** Session authentication, `tenantId`, and role permissions (`SUPER_ADMIN`, `ADMIN`, `TECHNICIAN`, `RECEPTIONIST`) are enforced server-side.
- [ ] **Strict Typing:** Zero `any` introduced in `src/use-cases/`, `src/app/api/`, or `src/lib/`.
- [ ] **Package Policy:** Only `npm` / `package-lock.json` used (no `yarn.lock`, `pnpm-lock.yaml`, or `bun.lockb`).

## Verification Checklist

- [ ] Unit / integration tests added or updated for the changes
- [ ] `npx prisma format --check` and `npx prisma validate` pass
- [ ] `npx tsc --noEmit` passes
- [ ] `npm run lint` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes
