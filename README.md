# FIX-AI-NEXT — Multi-Tenant Workshop Management System

[![CI Pipeline](https://github.com/elKevin24/FIX-AI-NEXT/actions/workflows/ci.yml/badge.svg)](https://github.com/elKevin24/FIX-AI-NEXT/actions/workflows/ci.yml)
[![License: AGPL v3](https://img.shields.io/badge/License-AGPLv3-blue.svg)](./LICENSE)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org/)
[![PostgreSQL 18](https://img.shields.io/badge/PostgreSQL-18-336791?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![TypeScript 5](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

Open-source **SaaS platform for electronics and repair workshops**, built on Next.js 16 (App Router), React 19, Prisma 7, and PostgreSQL 18 with strict multi-tenant isolation, Point of Sale (POS), inventory control, service templates, PDF/80mm thermal ticketing, and automated notifications. *(Estado real: ver los issues abiertos en GitHub y el último run de CI — no asumir "production-hardened" sin revisar las puertas Go/No-Go vigentes, issue #130.)*

---

## Core Capabilities

- **Strict Multi-Tenant Isolation:** Shared database, shared schema architecture enforced by `getTenantPrisma(tenantId, userId)` (`src/lib/tenant-prisma.ts`), automatic audit attribution (`createdById` / `updatedById`), and PostgreSQL integrity constraints.
- **End-to-End Ticket Lifecycle:** Guided workflow (`OPEN` → `IN_PROGRESS` → `WAITING_FOR_PARTS` → `RESOLVED` → `CLOSED` / `CANCELLED`), technician availability checks, SLA monitoring, and reusable **Service Templates** with atomic inventory reservation.
- **Inventory & Point of Sale (POS):** Part stock management, purchase orders, POS sales with **Cash Register** shifts/cuts, quotations, credit notes, and atomic stock deduction inside Prisma transactions.
- **Invoicing & Thermal Printing:** Half-letter PDF invoices (`@react-pdf/renderer`) and 80mm thermal receipts with QR tracking links.
- **Role-Based Access Control (RBAC):** Hierarchical permissions across `SUPER_ADMIN` (singleton), `ADMIN`, `TECHNICIAN`, and `RECEPTIONIST`.
- **Public Customer Portal:** Real-time repair status lookup and remote part/budget approval for customers.
- **Automated Notifications:** Transactional emails built with `@react-email/components` delivered via native **Resend API** (with SMTP and dev-log fallbacks).

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework & Runtime** | Next.js `16.x` (App Router, Turbopack, `output: 'standalone'`), React `19.x`, TypeScript `5.x` |
| **Database & ORM** | PostgreSQL `18` (Docker `postgres:18-alpine` / Neon Serverless), Prisma `7.x` (`@prisma/adapter-neon`, `@prisma/adapter-pg`) |
| **Auth & Security** | NextAuth `v5` (JWT sessions), Zod `v4`, Upstash Redis + Ratelimit, `src/proxy.ts` fail-closed route guard |
| **Email & Documents** | Resend REST API / Nodemailer SMTP, `@react-email/components`, `@react-pdf/renderer`, `exceljs`, `qrcode` |
| **Observability & PWA** | Sentry (`@sentry/nextjs`), Serwist (`@serwist/turbopack`), Vercel Analytics & Speed Insights |
| **Testing & Quality** | Vitest `4.x`, Playwright `1.x`, ESLint `9.x` + `eslint-plugin-security` |

---

## Multi-Tenant & Free-Tier Architecture

```mermaid
flowchart TB
    CLIENT["Browser / Workshop Staff / Customer Portal"]

    subgraph EDGE["Next.js 16 Edge & Server Runtime (src/proxy.ts + App Router)"]
        PROXY["proxy.ts: Auth Guard + Distributed Rate Limiting"]
        ACTIONS["Server Actions & API Routes (Zod safeParse + RBAC)"]
        USECASES["Clean Use Cases (Strict TypeScript)"]
        TENANT["getTenantPrisma(tenantId, userId)"]
    end

    subgraph DATA["Data & Free-Tier Cloud Services"]
        PG[("PostgreSQL 18\n(Neon / Docker PG 18)")]
        REDIS[("Upstash Redis\n(Rate Limiting)")]
        BLOB[("Vercel Blob\n(Attachments & Assets)")]
        RESEND["Resend API / SMTP\n(Transactional Email)"]
    end

    subgraph CRONS["Scheduled Automation"]
        VCRON["Vercel Daily Cron\n(/api/cron/quotations)"]
        GHCRON["GitHub Actions Hourly Cron\n(/api/cron/sla-check)"]
    end

    CLIENT --> PROXY
    PROXY --> REDIS
    PROXY --> ACTIONS
    ACTIONS --> USECASES
    USECASES --> TENANT
    TENANT --> PG
    USECASES --> BLOB
    USECASES --> RESEND
    VCRON -->|"Bearer CRON_SECRET"| ACTIONS
    GHCRON -->|"Bearer CRON_SECRET"| ACTIONS
```

---

## Quick Start

### 1. Local Development (Docker PostgreSQL 18 or Neon)

**Prerequisites:** Node.js `22.x`, `npm`, and Docker (or a Neon account).

```bash
git clone https://github.com/elKevin24/FIX-AI-NEXT.git
cd FIX-AI-NEXT
npm ci
cp .env.example .env.local
```

Configure `.env.local` (generate `AUTH_SECRET` with `openssl rand -base64 32`), then start PostgreSQL 18:

```bash
# Option A: Local Docker PostgreSQL 18
npm run db:start
# Set in .env.local:
# DATABASE_URL="postgresql://workshop_user:workshop_pass@localhost:5432/workshop_db"
# DIRECT_DATABASE_URL="postgresql://workshop_user:workshop_pass@localhost:5432/workshop_db"

# Apply migrations and seed initial demo data
npx prisma migrate deploy
npm run db:seed

# Start the development server
npm run dev
```

*(Option B: Point `DATABASE_URL` and `DIRECT_DATABASE_URL` in `.env.local` to a Neon branch before running `npx prisma migrate deploy && npm run db:seed`.)*

---

### 2. Docker Full-Stack Self-Hosting (1 Command)

Run both PostgreSQL 18 and the Next.js 16 `standalone` production container together:

1. Create a `.env` file (or export `AUTH_SECRET`) with a strong secret before building:
   ```bash
   cp .env.example .env
   # Set AUTH_SECRET=$(openssl rand -base64 32) inside .env
   ```
2. Launch the full stack:
   ```bash
   docker compose --profile fullstack up -d --build
   ```
3. Run database migrations against the running database container (first run):
   ```bash
   docker compose exec app npx prisma migrate deploy
   ```

> **Important HTTPS / Reverse-Proxy Note for Self-Hosting:**  
> In production (`NODE_ENV=production`), `src/auth.config.ts` enables `useSecureCookies: true` and uses the `__Host-next-auth.session-token` cookie (`secure: true`, `path: /`).  
> - **`http://localhost:3000`** works out of the box locally because modern browsers treat `localhost` as a secure context.  
> - **Remote LAN IPs or custom domains** **require HTTPS** via a reverse proxy (such as **Caddy**, **Nginx**, or **Traefik**) terminating TLS in front of port `3000`; otherwise browsers will reject the `__Host-` session cookie on login.

---

### 3. Vercel + Neon Cloud Deploy (100% Free Tier)

1. **Database:** Provision a free **Neon PostgreSQL 18** project (`DATABASE_URL` pooled + `DIRECT_DATABASE_URL` unpooled).
2. **Hosting:** Import the repository into **Vercel** (`Build Command`: `npx prisma generate && next build`, `Install Command`: `npm ci`).
3. **Rate Limiting & Storage:** Add **Upstash Redis** (Free plan, exposes `KV_REST_API_URL` / `KV_REST_API_TOKEN` or `UPSTASH_REDIS_REST_*`) and **Vercel Blob** (`BLOB_READ_WRITE_TOKEN`).
4. **Transactional Email:** Add a free **Resend** API key (`RESEND_API_KEY`) or configure SMTP variables.
5. **Cron Automation:**
   - `vercel.json` runs the daily `/api/cron/quotations` job (`0 8 * * *`) within Vercel Hobby limits.
   - `.github/workflows/cron-sla.yml` runs `/api/cron/sla-check` hourly for free via GitHub Actions — configure `CRON_SECRET` (repository secret) and `APP_URL` (repository variable) in **GitHub Settings → Secrets and variables → Actions**.

---

## Environment Variables Overview

See [`.env.example`](./.env.example) for the complete template:

| Category | Variables | Notes |
| :--- | :--- | :--- |
| **Auth & App URL** | `AUTH_SECRET`, `AUTH_URL`, `NEXTAUTH_URL`, `NEXT_PUBLIC_APP_URL`, `SUPERADMIN_EMAILS` | Keep `AUTH_URL` / `NEXTAUTH_URL` at `http://localhost:3000` for local dev |
| **Database** | `DATABASE_URL`, `DIRECT_DATABASE_URL` | Pooled + direct PostgreSQL 18 connection strings |
| **Email** | `EMAIL_PROVIDER`, `EMAIL_FROM`, `RESEND_API_KEY`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` | Provider priority: explicit `EMAIL_PROVIDER` → `RESEND_API_KEY` → `SMTP_*` → `log` |
| **Rate Limiting** | `UPSTASH_REDIS_REST_URL` / `KV_REST_API_URL`, `UPSTASH_REDIS_REST_TOKEN` / `KV_REST_API_TOKEN` | Supports both direct Upstash and Vercel Marketplace KV env vars |
| **Storage & Crons** | `BLOB_READ_WRITE_TOKEN`, `CRON_SECRET` | `CRON_SECRET` protects `/api/cron/*` endpoints |
| **Observability** | `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | Optional Sentry error tracking |

---

## Documentation

- **[Documentation Index](./docs/INDEX.md)** — Architecture guides, design system, and setup docs
- **[Master Roadmap](./docs/ROADMAP_MASTER.md)** — Verified progress across security, frontend, workflows, and triggers
- **[Contributing Guide](./CONTRIBUTING.md)** — Local setup, multi-tenant & Zod rules, verification commands
- **[Security Policy](./SECURITY.md)** — Responsible vulnerability disclosure and scope
- **[Code of Conduct](./CODE_OF_CONDUCT.md)** — Contributor Covenant v2.1

---

## Contributing & License

Contributions are welcome! Please read [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md) before opening a pull request.

This project is licensed under the **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)** — see [`LICENSE`](./LICENSE) for the full official text. If you run a modified version of this software over a network and allow users to interact with it, you must make the complete corresponding source code available under the AGPL-3.0 license.

> **Nota (issue #133):** esta sección es información general, **no asesoría legal**. El modelo de licencia registrado es **AGPL abierto tal cual** (decisión 2026-12-12): todo el proyecto se distribuye bajo AGPL-3.0-only, sin componentes cerrados. Si en el futuro se abre un modelo open-core o excepción comercial, deberá documentarse en [`docs/LICENSE_DECISION.md`](./docs/LICENSE_DECISION.md) antes de monetizar o aceptar contribuciones externas con fines comerciales.
