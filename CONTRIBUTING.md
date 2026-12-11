# Contributing to FIX-AI-NEXT

Thank you for your interest in contributing to **FIX-AI-NEXT**! Every contribution—bug fixes, documentation improvements, tests, and new features—helps make this open-source multi-tenant workshop management system better.

By participating in this project, you agree to abide by our [Code of Conduct](./CODE_OF_CONDUCT.md). All contributions are licensed under **AGPL-3.0-only** (see [LICENSE](./LICENSE)).

---

## Table of Contents

- [Prerequisites](#prerequisites)
- [Local Development Setup](#local-development-setup)
- [Mandatory Architecture & Security Rules](#mandatory-architecture--security-rules)
- [Verification Commands](#verification-commands)
- [Pull Request Workflow](#pull-request-workflow)

---

## Prerequisites

- **Node.js:** `22.x` LTS (matching CI)
- **Package Manager:** **`npm` only** (this repository enforces an npm lockfile policy—do **not** commit `yarn.lock`, `pnpm-lock.yaml`, or `bun.lockb`)
- **Database:** PostgreSQL **18** via Docker (`npm run db:start`) **or** a [Neon](https://neon.tech) branch

---

## Local Development Setup

### 1. Fork & Clone

```bash
git clone https://github.com/<your-username>/FIX-AI-NEXT.git
cd FIX-AI-NEXT
```

### 2. Install Dependencies

```bash
npm ci
```

> `postinstall` automatically runs `npx prisma generate`.

### 3. Configure Environment Variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Set at minimum:
- `AUTH_SECRET` (generate with `openssl rand -base64 32`)
- `AUTH_URL=http://localhost:3000` and `NEXTAUTH_URL=http://localhost:3000`
- `NEXT_PUBLIC_APP_URL=http://localhost:3000`
- `DATABASE_URL` and `DIRECT_DATABASE_URL` (see Step 4 below)

### 4. Start & Migrate the Database

Choose **one** of the following options:

#### Option A: Local Docker PostgreSQL 18 (Recommended for offline/local work)

```bash
npm run db:start
```

Set your database URLs in `.env.local`:

```env
DATABASE_URL="postgresql://workshop_user:workshop_pass@localhost:5432/workshop_db"
DIRECT_DATABASE_URL="postgresql://workshop_user:workshop_pass@localhost:5432/workshop_db"
```

Apply migrations and seed sample data:

```bash
npx prisma migrate deploy
npm run db:seed
```

#### Option B: Neon PostgreSQL Branch

1. Create a development branch in your Neon project.
2. Set `DATABASE_URL` to the **pooled** connection string and `DIRECT_DATABASE_URL` to the **direct (unpooled)** connection string in `.env.local`.
3. Run migrations and seed:

```bash
npx prisma migrate deploy
npm run db:seed
```

### 5. Run the Development Server

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000).

---

## Mandatory Architecture & Security Rules

All pull requests must adhere to these non-negotiable engineering standards:

1. **Multi-Tenant Isolation (`getTenantPrisma`):**
   - **Always** use `getTenantPrisma(tenantId, userId)` from `src/lib/tenant-prisma.ts` for tenant-scoped queries and mutations.
   - **Never** call raw `prisma.<model>.*` directly inside tenant business logic, Server Actions, or tenant API routes. Raw `prisma` is restricted to `SUPER_ADMIN`, system-wide cron jobs, and pre-tenant auth resolution.
2. **Input Validation (Zod):**
   - Every Server Action and API endpoint accepting user input (`FormData`, JSON payloads, or query parameters) **must** validate input using Zod schemas defined in `src/lib/schemas.ts` (with `.safeParse(...)`).
3. **Strict TypeScript (Zero `any` in Backend):**
   - Do **not** introduce `any` in `src/use-cases/`, `src/app/api/`, or `src/lib/`. Use Prisma generated types (`Prisma.*`, `Prisma.TransactionClient`, `Prisma.TicketGetPayload<...>`) and explicit interfaces.
4. **RBAC & Auth Guards:**
   - Verify `auth()` session, `session.user.tenantId`, and `session.user.role` (`SUPER_ADMIN`, `ADMIN`, `TECHNICIAN`, `RECEPTIONIST`) in every protected Server Action and API route.
5. **Database Migrations:**
   - If you modify `prisma/schema.prisma`, generate a clean migration (`npm run db:migrate`) and verify both `npx prisma format --check` and `npx prisma validate`.
6. **Package Lockfile Policy:**
   - Use `npm` exclusively. Keep `package-lock.json` consistent and free of unrelated edits.

---

## Verification Commands

Before opening or updating a pull request, run the full local verification suite:

```bash
npx prisma format --check
npx prisma validate
npx tsc --noEmit
npm run lint
npm test
npm run build
```

If you are adding or modifying backend files, also confirm zero `any` tokens were introduced in `src/use-cases/`, `src/app/api/`, and `src/lib/tenant-prisma.ts`.

---

## Pull Request Workflow

1. Check [existing issues](https://github.com/elKevin24/FIX-AI-NEXT/issues) or open a new issue using our issue forms before starting major work.
2. Create a focused branch from `master`:
   - `feat/<short-description>` for new features
   - `fix/<short-description>` for bug fixes
   - `docs/<short-description>` for documentation updates
3. Write unit/integration tests for new business logic or bug fixes.
4. Run all [verification commands](#verification-commands) locally.
5. Open a Pull Request targeting `master` and complete every item in `.github/PULL_REQUEST_TEMPLATE.md`.

> **Security issues:** Never open a public issue or PR for a security vulnerability. Use [GitHub Private Security Advisories](https://github.com/elKevin24/FIX-AI-NEXT/security/advisories/new) instead.

---

## Branch protection & dependency policy (issues #127/#128)

- `master` debe protegerse en GitHub (Settings → Branches): cambios solo vía Pull Request,
  push directo bloqueado, y check requerido **`Typecheck, Lint, Test & Security Audit`**
  (job `validate-and-test` de `.github/workflows/ci.yml`, actualizado antes de mergear).
- El paso `npm audit --audit-level=high` es **bloqueante** (sin `continue-on-error`):
  un high/critical en el árbol debe romper el CI. Los moderate no bloquean ese paso;
  se revisan en la revisión de dependabot/outdated.
- Dependencias: no se aceptan rangos `^` sobre versiones **beta** críticas.
  `next-auth` está fijado exacto (`5.0.0-beta.32`) hasta migrar a una estable de Auth.js v5.
- Parches/minores: revisión normal + CI verde. Majores y betas: revisión manual del
  changelog, actualización aislada en un PR y `npm run check:all` completo antes de mergear.
  Dependabot ignora `semver-major` globalmente (`.github/dependabot.yml`) a propósito.
- `npm outdated` se revisa en cada release; lo diferido se anota en el issue/PR en vez
  de actualizar por actualizar.
- Desarrollo local / E2E: tras `npm run db:seed`, el perfil `superAdmin` NO lo crea el seed
  de Prisma. Ejecuta `SUPERADMIN_EMAIL=... SUPERADMIN_PASSWORD=... npx tsx scripts/seed-superadmin.ts`
  (script `neon:superadmin`) o el setup de Playwright fallará en el primer perfil (#121).
- Cobertura (#129): umbrales globales 60/50/60/60 (statements/branches/functions/lines)
  y umbrales por directorio crítico en `vitest.config.ts`. `src/app/api/cron/**` está en 0%
  y no tiene piso positivo hasta que existan tests (#117); la rampa es +5 pts por release
  en módulos críticos hasta ≥60% de líneas, nunca bajar umbrales para pasar el CI.
