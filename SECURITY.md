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

### Out of Scope

- Automated vulnerability scanning, brute-force, or denial-of-service testing against live hosted instances you do not own.
- Issues requiring physical access to a user's unlocked browser session or self-hosted server without an application flaw.
- Missing rate-limit or security-header findings in local `NODE_ENV=development` mode when explicitly documented for local dev.
