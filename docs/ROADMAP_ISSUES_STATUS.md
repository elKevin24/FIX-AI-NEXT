# 📋 Roadmap de Resolución de Issues (`#68`–`#119`) — FIX-AI-NEXT

**Corte:** `2026-12-06` · **Rama:** `master` (`52b76c3`) · **Working tree:** 112 archivos modificados/nuevos de **Ola 2** en verificación final.

---

## 📊 Resumen de Avance

| Métrica | Cantidad | Estado |
|---|---:|---|
| **Issues cerrados en GitHub** (`#68`, `#85`, `#89`–`#95`) | **9 / 52** | ✅ Commiteados en `master` |
| **Issues implementados en working tree (sin commit)** (`#73`, `#81`, `#82`, `#96`–`#101`) | **9 / 52** | 🔄 Ola 2 en verificación final (`Reviewer`/`Challenger`) |
| **Issues pendientes de implementar** (Olas 3–5) | **30 / 52** | ⏳ Por ejecutar |
| **Fuera de alcance v2.0** (`v2.1` `#86`–`#88` + módulo nuevo `#108`) | **4 / 52** | 📌 Backlog futuro |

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
- [x] **#94** — `[CRÍTICO]` IDOR cross-tenant en `TechnicianUnavailability` *(validación a nivel de aplicación; migración de columna `tenantId` en Neon pendiente en Ola 5)*
- [x] **#95** — `[CRÍTICO]` Inyección cross-tenant de FKs (`customerId`, `assignedToId`, `cashRegisterId`) en Cotizaciones, POS y Tickets

---

## 🔄 Ola 2 — RBAC, Controles Financieros, Adjuntos y Fugas (EN VERIFICACIÓN — WORKING TREE)

Cambios aplicados en 112 archivos locales (sin commit aún por política de ahorro de tokens). `tsc`, `lint`, `test` y `build` pasaron en Iteración 1; cerrando 3 edge cases detectados por `Challenger` en `#97`–`#99`.

- [ ] **#73** — `[ALTO]` Creación de plantilla de servicio devuelve Permiso denegado *(fix aplicado en `service-template-actions.ts`, pendiente cierre)*
- [ ] **#81** — `[ALTO]` Auditar protección de todas las rutas `/dashboard/*` *(guardas aplicadas en páginas de dashboard, pendiente cierre)*
- [ ] **#82** — `[MEDIO]` Verificar enumeración de usuarios en login *(fix aplicado, pendiente cierre)*
- [ ] **#96** — `[ALTO]` Bypass RBAC en `updateTenantSettings` y `updatePart` *(fix aplicado en `part-actions.ts` y vistas, pendiente cierre)*
- [ ] **#97** — `[ALTO]` Brechas RBAC, manipulación de precios en Notas de Crédito y descuentos sin límite en POS/Facturación/Caja *(remediando último edge case)*
- [ ] **#98** — `[ALTO]` Escalación de privilegios en mutaciones de Tickets, repuestos/servicios, plantillas y usuarios *(remediando último edge case)*
- [ ] **#99** — `[ALTO]` Adjuntos de tickets en Vercel Blob (`access: public`, `text/plain` bypass, `DELETE` sin ownership) *(remediando último edge case)*
- [ ] **#100** — `[MEDIO]` Fuga de notas internas (`isInternal: true`) y URLs de dashboard en PDF de entrega y correos al cliente *(fix y tests aplicados, pendiente cierre)*
- [ ] **#101** — `[MEDIO]` Colisión de prefijos Redis en `proxy.ts` y validación Zod incompleta *(fix aplicado, pendiente cierre)*

---

## ⏳ Ola 3 — Bloqueadores Críticos de Frontend y Flujos Core (PENDIENTE)

- [ ] **#102** — `[CRÍTICO]` Enlaces Editar de Repuestos y Usuarios devuelven 404 + patrón `<Link><Button>`
- [ ] **#103** — `[CRÍTICO]` Robo de foco en cada tecla dentro de `<Modal>` y cierre accidental con Espacio (`onClose` en `useEffect`)
- [ ] **#104** — `[CRÍTICO]` Bucle de redirección tras cambio obligatorio de contraseña temporal (JWT cacheado 5 min)
- [ ] **#105** — `[CRÍTICO]` Portal público `/tickets/status` y buscador en `/` (soporte `TK-`/teléfono y UI `publicCustomerApproval`)
- [ ] **#106** — `[CRÍTICO]` Crash `TypeError` al buscar repuestos sin SKU en Cotizaciones POS y límite de 20 clientes sin email
- [ ] **#69** — `[CRÍTICO]` Venta POS no se completa (`serializeDecimal`, `CHECK` en schema, `uuidField`, `<Modal>`)
- [ ] **#70** — `[ALTO]` Ticket no actualiza UI tras cambiar a `RESOLVED` (`revalidatePath` / `router.refresh()`)
- [ ] **#71** — `[ALTO]` Detalle de cliente devuelve 404 en `/dashboard/customers/[id]`
- [ ] **#72** — `[MEDIO]` Enlace Editar de cliente (`<Link><Button>` en `CustomersClient`)
- [ ] **#74** — `[MEDIO]` Asignar técnico a ticket (refresco UI y transición de estado)
- [ ] **#75** — `[MEDIO]` Agregar repuesto a ticket y flujo `WAITING_APPROVAL` en `TicketWorkflowActions`
- [ ] **#76** — `[MEDIO]` Verificación de descuento de stock tras venta POS
- [ ] **#77** — `[ALTO]` Comboboxes/selects cortados en modales y dark mode en `TicketDialogs.module.css`
- [ ] **#78** — `[MEDIO]` Botones de acción de tabla en Clientes y Tickets (`<Button as={Link}>`)

---

## ⏳ Ola 4 — UX, Paginación, Reportes y A11y Remanente (PENDIENTE)

- [ ] **#107** — `[ALTO]` Estado congelado (`useState(initial...)`) en Cotizaciones, Devoluciones, Facturas y Notificaciones
- [ ] **#109** — `[ALTO]` 4 páginas sin enlaces en UI (SLA, Cambiar Contraseña, Disponibilidad, Audit Logs) + re-cierre en `AddAvailabilityDialog`
- [ ] **#110** — `[ALTO]` Edición de `category`, `location` y `minStock` en Repuestos + `firstName`/`lastName` en `EditUserForm`
- [ ] **#111** — `[ALTO]` `.findMany()` sin paginación en 6 módulos, `ExportButton` en móvil/teclado y falta `loading.tsx`/`not-found.tsx` en `/dashboard`
- [ ] **#112** — `[MEDIO]` A11y WCAG AA remanente (`GlobalSearch`, modal `InvoiceDetailClient`, `PASSWORD_POLICY` en `/reset-password`, `ConfirmDialog`) *(nota: `<main>` y `SalesHistoryClient` ya resueltos en `80bedc4`)*
- [ ] **#113** — `[MEDIO]` UI/Estilos remanentes (clases Tailwind huérfanas, traducción al español, filtrado RBAC completo en `Sidebar.tsx`, `InvoiceDetailClient`)
- [ ] **#79** — `[BAJO]` Badge flotante de Issues visible en dev (`devIndicators: false`)
- [ ] **#80** — `[BAJO]` Input de fecha sin `htmlFor`/`id` y `outline: none` en Reportes
- [ ] **#83** — `[BAJO]` Botones de exportación en Reportes (`/dashboard/reports`)
- [ ] **#84** — `[MEDIO]` Métricas de ingresos en Reportes (`endDate` fin de día y stock real en `GetReportDataUseCase`)

---

## ⏳ Ola 5 — Integridad BD (Neon), Clean Architecture, Tests y DevOps (PENDIENTE)

> **Nota Neon:** Los cambios de esquema (`#94`, `#115`, `#116`, `#118`) deben consolidarse en una única migración SQL para revisar antes de ejecutar `npm run neon:migrate`.

- [ ] **#114** — `[ALTO]` Conectar los 6 repositorios huérfanos y eliminar acoplamiento inverso `BillingUseCases -> cash-register-actions`
- [ ] **#115** — `[ALTO]` Secuencias atómicas en BD para `INV-`, `PAY-`, `COT-`, `NC-` *(Nota: `ConvertQuotationToSaleUseCase` ya quedó transaccional en `936560a`)*
- [ ] **#116** — `[ALTO]` Reglas `onDelete` (`Cascade`/`SetNull`) y validación de dependencias en `DeleteUser`, `DeletePart` y `DeleteServiceTemplate`
- [ ] **#117** — `[ALTO]` Reactivar `actions-enhanced.test.ts`, tests reales de triggers SQL, ampliar `tenant-prisma-guard`, thresholds de cobertura y tests de rutas/use-cases al 0%
- [ ] **#118** — `[MEDIO]` Índices compuestos `[tenantId, ...]`, `User.@@unique([email, tenantId])`, `PasswordResetToken @@map` y `ServiceTemplate.defaultPriority` enum
- [ ] **#119** — `[MEDIO]` DevOps: 5 alertas Dependabot, limpiar `vercel-deploy.yml` / `neon-cleanup.yml`, `@next/bundle-analyzer` y cron de mantenimiento

---

## 📌 Backlog Fuera de Alcance v2.0

- [ ] **#86** — `[v2.1]` Self-signup y onboarding público de nuevos talleres (Multi-Tenant)
- [ ] **#87** — `[v2.1]` Soporte Multi-Idioma (i18n ES/EN)
- [ ] **#88** — `[v2.1]` Activación de RLS físico en Neon con rol dedicado no-owner (`app_user`)
- [ ] **#108** — `[ALTO]` Módulos nuevos completos: Órdenes de Compra (`PurchaseOrder`), Especializaciones (`TechnicianSpecialization`), `UserPresence`/`SessionLog`
