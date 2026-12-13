# Plan de Pruebas de Flujos (FLOW TEST PLAN)

Documento vivo para mapear los flujos de negocio de FIX-AI-NEXT a pruebas
automatizadas. Objetivo: detectar huecos antes de que lleguen a producción y
priorizar de forma explícita qué se cubre en cada iteración.

## Niveles de prueba

| Nivel | Herramienta | Ubicación | Requisitos | Comando |
| --- | --- | --- | --- | --- |
| Unitario | Vitest 4 + Testing Library | `src/**/*.test.ts(x)`, `tests/unit` | Ninguno (mocks) | `npm test` |
| Integración | Vitest + Postgres real | `tests/integration` | `RUN_DB_INTEGRATION_TESTS=true` y `DATABASE_URL` | `RUN_DB_INTEGRATION_TESTS=true npm test` |
| E2E | Playwright | `tests/e2e` | App en `http://localhost:3000`, BD con seed, `playwright/.auth/*.json` | `npx playwright test` |

Notas de E2E:

- `tests/e2e/auth.setup.ts` genera los `storageState` de los perfiles QA
  (superadmin, admin/manager/tech/viewer de T1 y admin de T2) definidos en
  `tests/e2e/helpers/qa-helpers.ts`.
- `tests/e2e/documents-exports-audit.spec.ts` y `attachments.spec.ts` solo
  validan la subida real a Vercel Blob cuando existe `BLOB_READ_WRITE_TOKEN`.
- En este entorno **no hay BD local**, por lo que la suite E2E no se ejecuta
  localmente; solo se valida que compile.

## Estados y prioridades

- **Cubierto**: el flujo crítico y sus ramas principales tienen prueba en el
  nivel adecuado.
- **Parcial**: hay pruebas de piezas o de un nivel, pero falta el flujo
  completo (camino feliz o un estado de error clave).
- **Faltante**: sin prueba automatizada.
- **P0**: dinero, aislamiento multi-tenant, autenticación o pérdida de datos.
- **P1**: flujo de negocio principal o seguridad relevante.
- **P2**: soporte, UI secundaria o mantenimiento.

## Matriz de flujos F1-F20

| ID | Flujo / dominio | Unit | Integración | E2E | Estado | Prioridad | Evidencia / hueco |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F1 | Autenticación y sesión (login/logout, usuario inactivo, `passwordMustChange`) | Sí (`auth.test`, `authenticate.test`, `proxy.test`, `login/page.test`) | - | `login.spec.ts` | Cubierto | P0 | Falta E2E de expiración de sesión real. |
| F2 | Aislamiento multi-tenant y RBAC | Sí (`tenant-prisma`, `tenant-isolation`, `authz`, `auth-utils`) | `tenant-prisma.integration`, `physical-rls.integration` | `multi-tenant-rbac.spec.ts`, `reports-rbac.spec.ts` | Cubierto | P0 | IDOR de tickets/clientes/usuarios validado. |
| F3 | Clientes (crear/editar/eliminar) | Sí (`CustomerUseCases`, `DeleteCustomerButton`) | - | Solo creación inline en `tickets.spec.ts` | Parcial | P1 | Falta E2E de edición y borrado desde UI. |
| F4 | Tickets CRUD y detalle | Sí (`CreateTicketUseCase`, `UpdateTicketUseCase`, `PrismaTicketRepository`) | - | `tickets.spec.ts`, `tickets-full-lifecycle.spec.ts` | Cubierto | P0 | - |
| F5 | Ciclo de vida del ticket (estados, notas, asignación) | Sí (`ticket-state-machine`, `UpdateTicketStatus`, `ExecuteTicketAction`) | - | `tickets-full-lifecycle.spec.ts`; IDOR de PDFs/adjuntos en `multi-tenant-rbac.spec.ts` | Cubierto | P0 | Aislamiento cross-tenant verificado en `/pdf/half-letter`, `/pdf/delivery-receipt`, `/pdf/work-order` y `/attachments/[attachmentId]` (403/404). |
| F6 | Registro público de taller (self-signup) | Sí (`auth-actions.test` → `registerWorkshop`) | - | **`register-workshop.spec.ts` (AÑADIDO)** | Cubierto | P1 | Rate limit de registro: 5 por IP / 15 min (los 5 proyectos Playwright lo consumen). |
| F7 | Verificación de email | Sí (`verify-email/page.test`, `email-verification.test`, `emails.test`) | - | **`verify-email.spec.ts` (AÑADIDO, mínimo)** | Parcial | P1 | E2E cubre sin token y token inválido; falta camino feliz con token real y reenvío. |
| F8 | Contraseñas (olvidar/restablecer/cambiar) | Sí (`reset-password/page.test`, `ChangePasswordForm.test`, `auth-actions.test`) | - | Smoke en `multi-tenant-rbac.spec.ts` | Parcial | P1 | Falta E2E de reset completo con token real. |
| F9 | Servicios y plantillas de servicio | Sí (`ServiceTemplateUseCases`, `service-template-actions`) | - | `service-templates.spec.ts`, `service-templates-wizard.spec.ts` | Cubierto | P1 | - |
| F10 | Adjuntos de ticket (subida/descarga/borrado) | Sí (`attachments/route.test`, `[attachmentId]/route.test`) | - | `documents-exports-audit.spec.ts` + **`attachments.spec.ts` (AÑADIDO)** | Parcial | P1 | La subida real E2E se omite sin `BLOB_READ_WRITE_TOKEN`. |
| F11 | Repuestos e inventario (stock atómico, aprobaciones) | Sí (`inventory`, `concurrency-inventory`, `PartUseCases`, `part-approval`, `ApproveTicketPartsUseCase`) | `neon-concurrency.integration` | Decremento de stock en `service-templates-wizard.spec.ts` | Cubierto | P0 | - |
| F12 | Cotizaciones | Sí (`quotation-actions`, `quotation-integration`, `quotation-cron`, `quotation-export`, modales POS) | - | **`quotations.spec.ts` (AÑADIDO)** | Parcial | P1 | Camino feliz crear→enviar→aceptar→convertir a venta con efectivo. Falta UI de rechazo/expiración. |
| F13 | POS y caja registradora | Sí (`POSUseCases`, `pos-actions`, `cash-register-actions`, `cash-cut`) | - | `pos-cash-register.spec.ts` | Cubierto | P0 | Incluye venta, historial y cierre de caja. |
| F14 | Facturas y notas de crédito | Sí (`BillingUseCases`, `invoice-actions`, `credit-note-integration`, UI de facturas) | - | Solo recibo de entrega PDF en `documents-exports-audit.spec.ts` | Parcial | P1 | Falta E2E de nota de crédito y anulación. |
| F15 | Reportes y exportaciones | Sí (`report-actions`, `quotation-export`, `ExportButton`) | - | `reports-rbac.spec.ts`, exports en `documents-exports-audit.spec.ts` | Cubierto | P1 | - |
| F16 | Documentos PDF e impresión (80mm, media carta, recibo) | Sí (`half-letter-format`, `Ticket80mm`, `PrintHalfLetterClient`, `print-guards`, ruta delivery-receipt) | - | `documents-exports-audit.spec.ts` | Cubierto | P1 | Magic bytes `%PDF` y QR verificados. |
| F17 | Notificaciones | Sí (`notifications`, `ticket-notifications`, `NotificationUseCases`, `NotificationBell`) | - | `notifications.spec.ts` | Cubierto | P2 | E2E solo abre el dropdown. |
| F18 | Búsqueda global y portal público de estado | Sí (`GlobalSearch`, páginas `/tickets/status`) | - | `public-ticket-status.spec.ts`, búsqueda en `documents-exports-audit.spec.ts` | Cubierto | P1 | - |
| F19 | Administración: usuarios, auditoría y settings del tenant | Sí (`UserUseCases`, `audit-actions`, `AuditUseCases`, `tenant-settings-actions`, `UsersClient`, paginación de auditoría) | - | RBAC en `multi-tenant-rbac.spec.ts`; auditoría smoke en `documents-exports-audit.spec.ts`; **`users.spec.ts` y `settings.sla.spec.ts` (AÑADIDOS)** | Parcial | P1 | Alta/edición/especialización/desactivación de usuario y guardado de SLA cubiertos; falta verificar una entrada de auditoría tras una acción sensible. |
| F20 | Cron, mantenimiento e infraestructura | Sí (rutas `cron/maintenance`, `cron/quotations`, `cron/sla-check`, `env`, `csp`, `email-service`, `health`) | `triggers-integrity.integration`, **`cron-jobs.integration.test.ts` (AÑADIDO)** | - (no tiene UI) | Cubierto | P2 | Integración real: expiración de cotizaciones por tenant y notificación SLA crítica con `GET /api/cron/sla-check`. |

Transversales E2E: `a11y.spec.ts` (WCAG AA con axe), `miller-heuristic.spec.ts`
(agrupación visual 7±2) y `locale.spec.ts` (i18n ES/EN). No pertenecen a un flujo
de negocio concreto.

## Specs añadidos en esta iteración

| Spec | Flujo | Qué cubre | Límite conocido |
| --- | --- | --- | --- |
| `tests/e2e/register-workshop.spec.ts` | F6 | Registro en `/register` con datos únicos, mensaje de éxito, login del ADMIN nuevo y llegada a `/dashboard`. | Consume 1 registro por proyecto de navegador (rate limit 5/15 min por IP). |
| `tests/e2e/verify-email.spec.ts` | F7 | `/verify-email` sin token y con token inválido: estado de error, enlace de reenvío y ausencia de 5xx. | No toca BD ni valida el camino feliz. |
| `tests/e2e/attachments.spec.ts` | F10 | Sección de adjuntos visible; subida por UI, listado, descarga por proxy autenticado y borrado con confirmación. | El bloque real de subida/borrado se omite con `test.skip` sin `BLOB_READ_WRITE_TOKEN`. |
| `tests/e2e/quotations.spec.ts` | F12 (F13 en la nomenclatura de la tarea) | Crea una cotización con un repuesto del seed, la envía, la acepta y la convierte en venta POS con pago en efectivo; verifica estado CONVERTED e historial. | Requiere caja abierta; deja la cotización CONVERTED (no borrable por dominio) e intenta anular la venta para restaurar stock. |
| `tests/e2e/multi-tenant-rbac.spec.ts` (ampliado) | F5 | Admin de T1 recibe 403/404 al pedir PDFs y adjuntos de un ticket de T2. | El bloque de adjuntos se omite si un servidor de producción no tiene Blob configurado. |
| `tests/integration/cron-jobs.integration.test.ts` | F20 (F19 en la nomenclatura de la tarea) | Siembra dos tenants y ejecuta `MarkExpiredQuotationsUseCase` y `GET /api/cron/sla-check` reales contra Postgres. | Solo corre con `RUN_DB_INTEGRATION_TESTS=true` y `DATABASE_URL`; pausa/restaura settings SLA de otros tenants durante la llamada. |
| `tests/e2e/locale.spec.ts` | i18n ES/EN (F9 en la nomenclatura de la tarea; transversal) | Cambia ES→EN desde el selector 'Idioma', verifica texto visible en inglés, cookie y localStorage `NEXT_LOCALE`, y persistencia tras recargar; restaura ES al final. | No verifica la preferencia en BD (estado compartido entre proyectos): esa persistencia está cubierta por `locale-actions.test` y `LocaleContext.test`. Se ejecuta una sola vez (proyecto chromium). |
| `tests/e2e/users.spec.ts` | F16 de la tarea → F19 de la matriz | Alta de un TÉCNICO con email único, edición de nombre/apellido, especialización, desactivación/reactivación y limpieza final. | El borrado final usa `DELETE /api/users/[id]` (mismas reglas #116 que la UI); si el histórico lo bloquea se deja el email único documentado. |
| `tests/e2e/settings.sla.spec.ts` | F18 de la tarea → F19 de la matriz | Cambia el umbral de advertencia SLA, verifica el mensaje de éxito y la persistencia tras recargar, y restaura el valor original. | Los umbrales SLA son estado compartido del tenant: se ejecuta una sola vez (proyecto chromium) para evitar carreras entre workers. |

## Huecos priorizados (siguiente iteración)

1. **P1 - F7**: E2E del camino feliz de verificación (token real generado por la
   app + `emailVerifiedAt` actualizado) y reenvío desde login.
2. **P1 - F8**: E2E de restablecimiento de contraseña completo.
3. **P1 - F3**: E2E de edición y borrado de clientes.
4. **P1 - F14**: E2E de nota de crédito y anulación (la cotización ya tiene
   camino feliz E2E).
5. **P2 - F19**: verificación E2E de una entrada de auditoría tras una
   acción sensible (la gestión de usuarios y los settings SLA ya están
   cubiertos por `users.spec.ts` y `settings.sla.spec.ts`).

## Referencias

- `docs/TESTING.md`: estrategia general de pruebas.
- `playwright.config.ts`: proyectos de navegador, `baseURL` y `webServer`.
- `tests/e2e/helpers/qa-helpers.ts`: credenciales, `storageState` y monitores de
  errores de runtime.
