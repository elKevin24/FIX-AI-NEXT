# Security Policy

## Supported Versions

Security updates are actively applied to the current release line on `master`:

| Version | Supported | Notes |
| :--- | :--- | :--- |
| `v2.x` (`master` / current) | :white_check_mark: Yes | Active security patches and hardening |
| `1.1.x` | :white_check_mark: Yes | Current tagged package baseline |
| `< 1.1.0` | :x: No | Please upgrade to the latest release |

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues, discussions, or pull requests.**

Report all security issues privately via **GitHub Private Security Advisories**:

- **Submit an advisory:** https://github.com/elKevin24/FIX-AI-NEXT/security/advisories/new

### What to Include

To help us reproduce and triage the issue quickly, please provide:
- A clear description of the vulnerability and its potential impact (e.g., cross-tenant data leak, privilege escalation, injection).
- Step-by-step reproduction instructions, proof-of-concept request/payload, or affected file paths.
- Environment details (local Docker, self-hosted, or Vercel/Neon deployment) and user role involved.

### Response SLA Targets

| Milestone | Target |
| :--- | :--- |
| Initial acknowledgment | Within **48 hours** |
| Triage & severity assessment | Within **5 business days** |
| Critical severity fix target | Within **7 days** |
| High severity fix target | Within **14 days** |
| Medium / Low severity fix target | Within **30 days** or next release |

We will keep you updated throughout investigation and remediation, and credit your contribution in the security advisory once a fix is released (unless you prefer to remain anonymous).

## Security Scope

FIX-AI-NEXT is a **multi-tenant** SaaS application. We treat the following areas as high-priority security boundaries:

- **Multi-Tenant Isolation:** Enforcement of `tenantId` scoping via `getTenantPrisma(tenantId, userId)` (`src/lib/tenant-prisma.ts`), prevention of cross-tenant IDOR on tickets, customers, parts, invoices, POS sales, and audit logs.
- **Database Integrity & Triggers:** PostgreSQL triggers, atomic inventory/cash-register transactions, and Row-Level Security (RLS) controls.
- **Role-Based Access Control (RBAC):** Strict privilege separation across `SUPER_ADMIN` (singleton), `ADMIN`, `TECHNICIAN`, and `RECEPTIONIST` roles.
- **Input Validation & Injection Prevention:** Mandatory Zod schema validation (`src/lib/schemas.ts`) on all Server Actions and API route handlers.
- **Authentication, Session & Edge Controls:** NextAuth v5 (`__Host-next-auth.session-token` in production), `src/proxy.ts` fail-closed route guards, distributed Upstash Redis rate limiting, and `CRON_SECRET` constant-time verification (`crypto.timingSafeEqual`).

## Known Accepted Risks & Hardening Roadmap

### CSP nonces deferred (issue #122)

The production Content-Security-Policy in `next.config.base.ts` (`buildSecurityHeaders`) currently allows `'unsafe-inline'` for `script-src` because the root layout (`src/app/layout.tsx`) renders two inline scripts: the static theme bootstrap (`THEME_SCRIPT`) and a static JSON-LD block. Neither interpolates user input, but `'unsafe-inline'` weakens XSS defense-in-depth. This risk is **accepted and tracked in issue #122** until a per-request nonce CSP is implemented:

- Plan: make `RootLayout` async, generate a nonce in `headers()`/`proxy`, emit `script-src 'self' 'nonce-…' 'strict-dynamic' https://va.vercel-scripts.com`, and pass the nonce to both inline scripts. **Read `node_modules/next/dist/docs/` first** — Next.js 16 nonce APIs differ from earlier majors.
- `connect-src` is already restricted to an allowlist (`'self'`, `https://va.vercel-scripts.com`, `https://*.sentry.io`, `https://*.ingest.sentry.io`; dev adds `ws:`/`wss:`) instead of the previous permissive `https:`.
- Future: add `report-uri`/`report-to` (Sentry) and deploy any nonce CSP in Report-Only mode first; validate `/login`, `/dashboard`, `/design-system`, and PDF routes after the change.

### Dependency surface notes (issue #126)

`exceljs` is used only in `src/app/api/export/[type]/route.ts` (authenticated, tenant-scoped, `canExportData`-gated) and only to **write** workbooks (`workbook.xlsx.writeBuffer()` / `workbook.csv.writeBuffer()`); the unzip/read path is never exercised by application code. The transitive `unzipper` dependency is pinned to `^0.12.5` via `overrides` in `package.json`, and `npm audit --audit-level=high` must stay at zero high/critical findings (enforced in CI, issue #127). The remaining moderate advisories in the `exceljs → archiver → glob` chain are accepted: no non-breaking fix exists (only an `exceljs` downgrade), and they affect only the authenticated export path; `minimatch` and `uuid` are pinned to patched versions via `overrides`.

### Out of Scope

- Automated vulnerability scanning, brute-force, or denial-of-service testing against live hosted instances you do not own.
- Issues requiring physical access to a user's unlocked browser session or self-hosted server without an application flaw.
- Missing rate-limit or security-header findings in local `NODE_ENV=development` mode when explicitly documented for local dev.
