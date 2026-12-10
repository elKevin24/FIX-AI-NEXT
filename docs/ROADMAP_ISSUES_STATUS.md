# 📋 Roadmap de Resolución de Issues (`#68`–`#119`) — FIX-AI-NEXT

**Corte:** `2026-12-09` · **Rama:** `master` · **Estado:** Olas 0–6 completadas y verificadas al 100% (`#68`–`#119`).

---

## 📊 Resumen de Avance

| Métrica | Cantidad | Estado |
|---|---:|---|
| **Issues completados (Olas 0–6)** (`#68`–`#119`) | **52 / 52** | ✅ 100% implementados, probados y verificados |
| **Issues pendientes de v2.0** | **0 / 52** | 🎉 Alcance v2.0 completo (aplicar migración Neon con `npm run neon:migrate`) |
| **Módulos v2.1 y Backlog (`#86`–`#88`, `#108`)** | **0 / 52** | ✅ Completados en Ola 6 |

---

## ✅ Ola 0 — Desbloqueo Local, CI Verde y Triage (COMPLETADA)

Commit en `master`: `936560a` (`fix(ola-0): integrate local fixes, restore CI/security hardening (#89, #90, #91)`)

- [x] **#68** — `[CRÍTICO]` Caja registradora no se abre *(ya resuelto en `80bedc4`, verificado y cerrado)*
- [x] **#85** — `CRITICO` Aplicación requiere `DATABASE_URL` para operaciones de escritura *(cerrado por diseño / nube Neon)*
- [x] **#89** — `[CRÍTICO]` Build roto en CI (`TS2459` / `Prisma` import) y `trufflehog@v3` inválido en `security.yml`
- [x] **#90** — `[ALTO]` Regresión de seguridad en `45c88fa` (`AUTH_SECRET` efímero en prod y relajación de `frame-ancestors`/`X-Frame-Options`)
- [x] **#91** — `[ALTO]` Job E2E & PostgreSQL Integration en CI (`TlsConnectionError`, `neon-concurrency`, specs Playwright)

---

## ✅ Ola 1 — Seguridad Crítica Multi-Tenant (COMPLETADA)

Commit en `master`: `52b76c3` (`fix(ola-1): harden multi-tenant isolation across audit, notifications, technicians & FKs (#92, #93, #94, #95)`)

- [x] **#92** — `[CRÍTICO]` Fuga cross-tenant de `AuditLog`, hashes `bcrypt` en logs y Server Actions sin `auth()` en `audit-actions.ts`
- [x] **#93** — `[CRÍTICO]` Server Actions expuestas sin `auth()` en `notifications.ts` y `service-template-actions.ts`
- [x] **#94** — `[CRÍTICO]` IDOR cross-tenant en `TechnicianUnavailability` *(validación a nivel de aplicación + columna `tenantId`, FK e índice compuesto consolidados en migración Ola 5)*
- [x] **#95** — `[CRÍTICO]` Inyección cross-tenant de FKs (`customerId`, `assignedToId`, `cashRegisterId`) en Cotizaciones, POS y Tickets

---

## ✅ Ola 2 — RBAC, Controles Financieros, Adjuntos y Fugas (COMPLETADA)

- [x] **#73** — `[ALTO]` Creación de plantilla de servicio devuelve Permiso denegado
- [x] **#81** — `[ALTO]` Auditar protección de todas las rutas `/dashboard/*`
- [x] **#82** — `[MEDIO]` Verificar enumeración de usuarios en login
- [x] **#96** — `[ALTO]` Bypass RBAC en `updateTenantSettings` y `updatePart`
- [x] **#97** — `[ALTO]` Brechas RBAC, manipulación de precios en Notas de Crédito y descuentos sin límite en POS/Facturación/Caja
- [x] **#98** — `[ALTO]` Escalación de privilegios en mutaciones de Tickets, repuestos/servicios, plantillas y usuarios
- [x] **#99** — `[ALTO]` Adjuntos de tickets en Vercel Blob (`access: public`, `text/plain` bypass, `DELETE` sin ownership)
- [x] **#100** — `[MEDIO]` Fuga de notas internas (`isInternal: true`) y URLs de dashboard en PDF de entrega y correos al cliente
- [x] **#101** — `[MEDIO]` Colisión de prefijos Redis en `proxy.ts` y validación Zod incompleta

---

## ✅ Ola 3 — Bloqueadores Críticos de Frontend y Flujos Core (COMPLETADA)

- [x] **#102** — `[CRÍTICO]` Enlaces Editar de Repuestos y Usuarios devuelven 404 + patrón `<Link><Button>`
- [x] **#103** — `[CRÍTICO]` Robo de foco en cada tecla dentro de `<Modal>` y cierre accidental con Espacio (`onClose` en `useEffect`)
- [x] **#104** — `[CRÍTICO]` Bucle de redirección tras cambio obligatorio de contraseña temporal (JWT cacheado 5 min)
- [x] **#105** — `[CRÍTICO]` Portal público `/tickets/status` y buscador en `/` (soporte `TK-`/teléfono y UI `publicCustomerApproval`)
- [x] **#106** — `[CRÍTICO]` Crash `TypeError` al buscar repuestos sin SKU en Cotizaciones POS y límite de 20 clientes sin email
- [x] **#69** — `[CRÍTICO]` Venta POS no se completa (`serializeDecimal`, `CHECK` en schema, `uuidField`, `<Modal>`)
- [x] **#70** — `[ALTO]` Ticket no actualiza UI tras cambiar a `RESOLVED` (`revalidatePath` / `router.refresh()`)
- [x] **#71** — `[ALTO]` Detalle de cliente devuelve 404 en `/dashboard/customers/[id]`
- [x] **#72** — `[MEDIO]` Enlace Editar de cliente (`<Link><Button>` en `CustomersClient`)
- [x] **#74** — `[MEDIO]` Asignar técnico a ticket (refresco UI y transición de estado)
- [x] **#75** — `[MEDIO]` Agregar repuesto a ticket y flujo `WAITING_APPROVAL` en `TicketWorkflowActions`
- [x] **#76** — `[MEDIO]` Verificación de descuento de stock tras venta POS
- [x] **#77** — `[ALTO]` Comboboxes/selects cortados en modales y dark mode en `TicketDialogs.module.css`
- [x] **#78** — `[MEDIO]` Botones de acción de tabla en Clientes y Tickets (`<Button as={Link}>`)

---

## ✅ Ola 4 — UX, Paginación, Reportes y A11y Remanente (COMPLETADA)

- [x] **#107** — `[ALTO]` Estado congelado (`useState(initial...)`) en Cotizaciones, Devoluciones, Facturas y Notificaciones
- [x] **#109** — `[ALTO]` 4 páginas sin enlaces en UI (SLA, Cambiar Contraseña, Disponibilidad, Audit Logs) + re-cierre en `AddAvailabilityDialog`
- [x] **#110** — `[ALTO]` Edición de `category`, `location` y `minStock` en Repuestos + `firstName`/`lastName` en `EditUserForm`
- [x] **#111** — `[ALTO]` `.findMany()` acotados en módulos de listado, `ExportButton` accesible en móvil/teclado y `loading.tsx`/`not-found.tsx` en `/dashboard`
- [x] **#112** — `[MEDIO]` A11y WCAG AA remanente (`GlobalSearch` combobox/teclado, modal `InvoiceDetailClient`, `PASSWORD_POLICY` en `/reset-password`, `ConfirmDialog`)
- [x] **#113** — `[MEDIO]` UI/Estilos remanentes (clases Tailwind huérfanas, traducción al español, filtrado RBAC completo en `Sidebar.tsx`, `InvoiceDetailClient`, `customers/[id]`)
- [x] **#79** — `[BAJO]` Badge flotante de Issues visible en dev (`devIndicators: false`)
- [x] **#80** — `[BAJO]` Input de fecha con `htmlFor`/`id` y foco accesible (`:focus-visible`) en Reportes
- [x] **#83** — `[BAJO]` Exportación CSV en Reportes (`/dashboard/reports`)
- [x] **#84** — `[MEDIO]` Métricas de ingresos en Reportes (`endDate` fin de día `23:59:59.999Z` y stock real en `GetReportDataUseCase`)

---

## ✅ Ola 5 — Integridad BD (Neon), Clean Architecture, Tests y DevOps (COMPLETADA)

> **Migración Neon lista:** Todos los cambios de esquema (`#94`, `#115`, `#116`, `#118`) se consolidaron en una única migración SQL idempotente: `prisma/migrations/20261208210000_ola5_schema_sequences_integrity/migration.sql`. Ejecutar `npm run neon:migrate` contra Neon en el despliegue.

- [x] **#114** — `[ALTO]` Conectados los 6 repositorios (`User`, `Invoice`, `CashRegister`, `AuditLog`, `ServiceTemplate`, `TenantSettings`) en sus Use Cases y eliminado acoplamiento inverso `BillingUseCases -> cash-register-actions` (registro atómico en caja dentro de `$transaction`)
- [x] **#115** — `[ALTO]` Secuencias atómicas en PostgreSQL (`invoice_sequences`, `payment_sequences`, `quotation_sequences`, `credit_note_sequences` + helper `getNextAtomicSequence` + triggers SQL de respaldo) para `INV-`, `PAY-`, `COT-`, `NC-`
- [x] **#116** — `[ALTO]` Reglas referenciales explícitas `onDelete` (`Cascade`/`SetNull`) en Prisma/SQL y validación de dependencias históricas en `DeleteUserUseCase`, `DeletePartUseCase` y `DeleteServiceTemplateUseCase`
- [x] **#117** — `[ALTO]` Reactivado `actions-enhanced.test.ts` (unitarios + integración DB bajo flag), verificación SQL real en `triggers-integrity.test.ts`, ampliación de `tenant-prisma-guard.test.ts` a `/dashboard` + paridad `TENANTED_MODELS`, thresholds de cobertura en `vitest.config.ts` y nuevas pruebas unitarias (`document-sequences`, `ServiceTemplateUseCases`, `DeleteUser`, `DeletePart`, `/api/cron/maintenance`)
- [x] **#118** — `[MEDIO]` Índices compuestos `[tenantId, ...]` en tablas operativas, `User.@@unique([email, tenantId])`, `PasswordResetToken @@map("password_reset_tokens")`, `ServiceTemplate.defaultPriority` migrado a enum `TicketPriority` y `TechnicianUnavailability.tenantId` (`#94`)
- [x] **#119** — `[MEDIO]` DevOps: endurecidos `vercel-deploy.yml` (sin caché obsoleta de `node_modules`, concurrencia y timeout) y `neon-cleanup.yml`, integrado `@next/bundle-analyzer` opt-in (`npm run analyze`), creado cron semanal `/api/cron/maintenance` + `.github/workflows/cron-maintenance.yml` y limpieza de dependencias

---

## ✅ Ola 6 — Módulos Nuevos (`#108`) y Funcionalidades v2.1 (`#86`–`#88`) (COMPLETADA)

- [x] **#86** — `[v2.1]` Self-signup y onboarding público de nuevos talleres (`/register` + Server Action `registerWorkshop` con rate-limit IP, validación Zod/`PASSWORD_POLICY` y creación atómica de `Tenant`, `TenantSettings` y `User` `ADMIN`)
- [x] **#87** — `[v2.1]` Soporte Multi-Idioma (i18n ES/EN) con `LocaleProvider`, persistencia en cookie `NEXT_LOCALE`/`localStorage` y selector compacto `LocaleSwitcher` en `TopNav`
- [x] **#88** — `[v2.1]` Activación de RLS físico en PostgreSQL/Neon (`prisma/migrations/20261209063000_ola6_neon_rls_policies/migration.sql` con función `app_tenant_rls_check` y políticas `tenant_isolation_policy` + helpers `runWithTenantRlsContext` y `runWithSystemContext` en `src/lib/system-prisma.ts`)
- [x] **#108** — `[ALTO]` Módulos nuevos completos:
  - **Órdenes de Compra (`PurchaseOrder`/`PurchaseItem`)**: Server Actions en `src/lib/purchase-order-actions.ts` y UI en `/dashboard/parts/purchase-orders` con recepción atómica e incremento automático de stock y costo unitario.
  - **Especializaciones Técnicas (`TechnicianSpecialization`)**: `toggleTechnicianSpecialization` en `src/lib/technician-actions.ts` y panel interactivo `TechnicianSpecializationsPanel` en `/dashboard/technicians/[id]/availability`.
  - **Sesiones Activas y Presencia (`SessionLog`/`UserPresence`)**: `getActiveSessionsAndPresence`, `revokeUserSession` y actualización automática de presencia en `src/lib/audit-actions.ts` + panel `ActiveSessionsSection` en `/dashboard/admin/audit-logs`.
