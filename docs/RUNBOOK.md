# Runbook operativo — FIX-AI-NEXT (issues #131/#132)

> Documento para que una segunda persona (u otro agente en contexto fresco) pueda operar el sistema sin depender del autor original. Revisado 2026-12-11. Fuente de verdad del estado: issues abiertos en GitHub + último run de CI, no los % de roadmaps (#130).

## 1. Mapa rápido de arquitectura

| Pieza | Ruta / servicio | Tests / issues relacionados |
|---|---|---|
| Auth (NextAuth v5 beta, pin exacto) | `package.json` (`next-auth@5.0.0-beta.32`), `src/auth.ts`, `src/proxy.ts` | #128 (política beta), #104/#82 abiertos |
| Aislamiento multi-tenant | `src/lib/tenant-prisma.ts` (`getTenantPrisma`), triggers en `prisma/migrations/` | `tests/unit/tenant-prisma*.test.ts`, `tests/integration/physical-rls.integration.test.ts` (#88 cerrado) |
| Casos de uso (Clean Architecture parcial) | `src/use-cases/**`, `src/lib/actions/**`, `src/lib/repositories/**` | #114 migración incompleta abierto |
| Billing / POS / cotizaciones / notas de crédito | `src/use-cases/{invoices,pos,quotations,credit-notes}/**` | `tests/unit/cash-cut.test.ts`, umbrales #129 en `vitest.config.ts` |
| Export XLSX | `src/app/api/export/[type]/route.ts` (único uso de exceljs, solo escritura) | #126 cerrado en código (ver `SECURITY.md`) |
| DB | Neon Postgres (Prisma 7) | #131 cuotas/salida |
| Rate limiting / proxy | Upstash Redis vía `src/proxy.ts` | #101 colisión de prefijos abierto |
| Adjuntos | Vercel Blob (hoy `access: public`, limitación de `@vercel/blob@0.27.x`) | #99 cerrado — el cliente solo ve el proxy autenticado; tratar URLs de Blob como públicas |
| Email | Resend / SMTP (`EMAIL_PROVIDER`) | #100 fuga en correos abierto |
| Observabilidad | Sentry (`@sentry/nextjs`), `/api/health`, `/api/ready` | — |
| Crons | GitHub Actions `cron-sla.yml` (horario), `cron-maintenance.yml`; Vercel Cron diario (`vercel.json`) | Ver §6 |

## 2. Deploy

### Vercel (producción habitual)
1. Push/PR a `master` → CI `validate-and-test` (`.github/workflows/ci.yml`) debe pasar; el deploy de Vercel (`.github/workflows/vercel-deploy.yml`) solo corre tras CI success.
2. Variables de entorno en el proyecto de Vercel (ver §4). Nunca commitearlas.
3. Verificar post-deploy: `GET /api/health`, `GET /api/ready` (alias `/health`, `/ready`), login smoke en `/login`.

### Local / Docker
```bash
npm ci
npx prisma migrate deploy
npm run db:seed
# Superadmin de plataforma (necesario para E2E; no lo crea prisma/seed.ts):
SUPERADMIN_EMAIL=adminkev@example.com SUPERADMIN_PASSWORD='DevSuperAdmin#2026!' npx tsx scripts/seed-superadmin.ts   # o: npm run neon:superadmin con env puesto
npm run dev        # desarrollo
npm run build && npm run start   # producción local
```
Verificación completa antes de merge: `npm run check:all` (= tsc + lint + test + build).

## 3. Backup y restore (Neon)

- **Instant restore:** en la consola de Neon, rama `production` → *Restore* / point-in-time recovery al timestamp anterior al incidente. Es el procedimiento preferido (no requiere dump).
- **Restore desde dump:**
  ```bash
  pg_dump "$DIRECT_DATABASE_URL" -Fc -f backup-$(date +%F).dump
  pg_restore --clean --if-exists -d "$DIRECT_DATABASE_URL" backup-YYYY-MM-DD.dump
  ```
- Probar el restore en una rama/base Neon desechable **antes** de confiar en él (hacerlo al menos al dar de alta al segundo operador, §8). Las migraciones Prisma viven en `prisma/migrations/`; tras un restore, ejecutar `npx prisma migrate deploy` y verificar `/api/ready`.

## 4. Secretos: inventario y rotación

| Secreto | Uso | Dónde vive | Rotación |
|---|---|---|---|
| `AUTH_SECRET` / `NEXTAUTH_SECRET` | Firma de sesión NextAuth | Vercel/CI env | Generar nuevo, desplegar; las sesiones viejas se invalidan |
| `DATABASE_URL` (pooled) / `DIRECT_DATABASE_URL` | Prisma con Neon | Vercel/CI env; rol en Neon | Rotar password del rol en Neon y actualizar ambos |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Rate limiting (`src/proxy.ts`) | Vercel env | Rotar token en Upstash, actualizar env, redeploy |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob (adjuntos) | Vercel env | Rotar en Vercel Storage; **ojo #99: hoy los blobs son públicos** |
| Token/programación de email (`EMAIL_PROVIDER`, `RESEND_API_KEY` o SMTP) | Envío de correos | Vercel env | Rotar en el proveedor |
| `CRON_SECRET` | Autenticación de rutas cron | Vercel + workflows | Actualizar en ambos lados el mismo día |
| `SENTRY_AUTH_TOKEN` | Source maps en build | CI/Vercel env | Rotar en Sentry |

Regla: ningún secreto en el repo; si uno se filtra, rotarlo **antes** de reescribir historia.

## 5. Diagnóstico: logs, Sentry, salud

1. `GET /api/ready`: comprueba DB y Redis; si falla Redis (cuota/error Upstash) ver §7.
2. Sentry: revisar issues nuevos de severidad critical/high primero; el `connect-src` de CSP permite `*.sentry.io` (`next.config.base.ts`).
3. Logs de Vercel (runtime) y runs de GitHub Actions (CI/crons) para correlacionar deploys y jobs.
4. Síntoma → pista: latencia Neon alta = compute pausado/escalado (§7); fallos de email = cuota Resend o credencial SMTP; 429 en rutas = Upstash o rate-limit de `/tickets/status/[id]`.

## 6. Crons: reinicio y verificación

- **GitHub `Cron SLA`** (`.github/workflows/cron-sla.yml`, horario) y **`cron-maintenance.yml`**: si fallan, revisar el run en Actions; relanzar con "Re-run jobs". No hay proceso residente que reiniciar.
- **Vercel Cron diario** (`vercel.json`): verificar en el dashboard de Vercel que el cron existe y su último resultado; los endpoints exigen `CRON_SECRET`.
- Tras cambiar `CRON_SECRET`, actualizarlo también donde disparan los workflows.

## 7. Cuotas free-tier, síntomas de agotamiento y plan de salida (issue #131)

| Proveedor | Qué se usa en free tier | Síntoma al agotar | Salida (sin cambio de código, solo env/conexión) |
|---|---|---|---|
| Neon | Postgres serverless, scale-to-zero | Latencia/timeouts en `/api/ready`, errores de conexión | Cambiar `DATABASE_URL`/`DIRECT_DATABASE_URL` a cualquier Postgres (Neon pago u otro); procedimiento de restore en §3 |
| Upstash Redis | Rate limiting en `src/proxy.ts` | Errores 429/500 en login y rutas públicas; `/api/ready` marca Redis | Subir plan o sustituir por otro Redis compatible actualizando `UPSTASH_REDIS_REST_*` (REST) — si se migra a Redis nativo hace falta tocar `src/proxy.ts` |
| Vercel Blob | Adjuntos de tickets (`access: public`, #99) | Subidas rechazadas ~cuota | Nuevo token/plan Blob; para salida real mover adjuntos a storage S3-compatible requiere cambio de código (no planeado hasta resolver #99) |
| Resend / SMTP | Correos transaccionales | Correos no salen, errores en logs de envío | Cambiar `EMAIL_PROVIDER` y credenciales a otro proveedor SMTP/Resend pago |
| GitHub Actions | CI + crons horarios | Jobs en cola/fallan por minutos | Pasar a plan pago o mover crons a Vercel Cron |

**Decisión (registrada 2026-12-11, revisable):** permanecer en free tier hasta que haya clientes reales pagando o se supere el 70% de cualquier cuota en un mes. Primer gasto al crecer: **Neon** (es la base de datos de todos los tenants), después **Upstash** (rate limiting es camino crítico en `proxy.ts`).

## 8. Segundo operador y onboarding (issue #132)

El conocimiento hoy está concentrado en una persona. Procedimiento mínimo:

1. **Accesos a transferir/invitar como segundo operador** (mismo nivel que el actual donde el plan lo permita): GitHub (org/repo admin), Vercel (proyecto), Neon (proyecto/organización), Upstash, Sentry, proveedor de email. Documentar quién tiene qué acceso y cuándo se concedió (esta tabla, sin secretos).
2. **Transferencia si el titular abandona:** los proveedores anteriores permiten transferir propiedad de proyecto/organización al segundo operador; hacerlo **antes** de perder acceso al correo propietario (recuperación de cuentas).
3. **Onboarding cronometrado (probar con una persona/agente en contexto fresco):** seguir §2 (levantar en local con seed + superadmin) y ejecutar `npm run check:all` + un smoke de login. Cronometrar y anotar dónde se atasca el documento; corregir el runbook, no la memoria del operador.
4. Ejercicio de restore (§3) en entorno desechable con el segundo operador antes de considerarlo "probado".

## 9. Rollback

- **Vercel:** *Deployments → … → Promote to Production* sobre el deployment anterior (instantáneo).
- **Código:** revertir el commit de `master` (`git revert <sha>`), nunca reescribir `master` protegido.
- **Datos:** si el deploy incluyó migración destructiva, usar Neon PITR a antes del deploy (§3) y considerar `prisma migrate deploy` sobre el schema restaurado.

## 10. RLS físico en PostgreSQL (#88)

- Las políticas RLS están en `prisma/migrations/20261209063000_ola6_neon_rls_policies` y `prisma/migrations/20261213000000_rls_fail_closed_and_sequences` (políticas fail-closed sobre tablas tenant, `*_sequences` y tablas hijas).
- Para aprovisionar el rol no-owner `app_user` en Neon sin `BYPASSRLS` (importante: **no** crear el rol desde la consola/CLI de Neon porque asigna `neon_superuser`), ejecutar `scripts/provision-neon-app-user.sql` como `neondb_owner` sobre `DIRECT_DATABASE_URL`.
- En runtime, `getTenantPrisma(tenantId, userId)` inyecta `set_config('app.current_tenant_id', tenantId, true)` dentro de transacciones (`$transaction` + `AsyncLocalStorage`) y las operaciones de sistema/públicas/auth usan `runWithSystemContext` de `src/lib/system-prisma.ts` (`set_config('app.bypass_rls', 'on', true)`).
- En pruebas unitarias (`NODE_ENV=test`), el envoltorio transaccional automático de RLS físico se activa con `ENABLE_PHYSICAL_RLS=true`; en staging/producción está activo por defecto.
