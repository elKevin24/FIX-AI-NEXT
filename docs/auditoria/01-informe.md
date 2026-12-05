# Etapa 1 — Informe de Auditoría Frontend (`FIX-AI-NEXT`)

> **Medidas de línea base:** ver [00-linea-base.md](file:///c:/Users/busqu/Documents/GitHub/FIX-AI-NEXT/docs/auditoria/00-linea-base.md).

## Resumen ejecutivo

El frontend de `FIX-AI-NEXT` tiene una base sólida en Next.js 16 (App Router, `proxy.ts`, `@react-pdf/renderer` solo en servidor, `jspdf`/`html2canvas`/`qrcode` con `import()` dinámico en `Ticket80mm` y uso extendido de `useActionState` y Zod). Sin embargo, la auditoría detectó **hallazgos graves** que deben atenderse antes de continuar: (1) **Server Actions públicas sin validar sesión ni tenant** en `service-template-actions.ts`, `notifications.ts` y `audit-actions.ts` con riesgo de lectura o escritura entre inquilinos; (2) el Service Worker de Serwist guarda en caché respuestas de `/api/*` y páginas `/dashboard/*` con datos privados; (3) `npm run build` y `tsc --noEmit` fallan en `master` por un error `TS2459` preexistente en `src/use-cases/index.ts:40`; y (4) existen fugas al bundle cliente de `password-utils.ts` + polyfills Node (`526 KB`), `@prisma/client` (`57 KB`) y `recharts` estático (`441 KB`), además de parpadeo de tema, fallos de contraste WCAG AA (2.04:1–3.3:1) y 47 reglas `backdrop-filter` sin respaldo `@supports`.

---

## 1. Sistema de diseño y tokens

| Aspecto | Estado | Evidencia (`archivo:línea`) | Qué falta / Hallazgo |
|---|---|---|---|
| Colores sueltos fuera de `globals.css` | **No cumple** | `src/app/page.module.css:173,237`, `src/components/ui/Badge.module.css:62-99`, `src/components/ui/Card.module.css:10,32`, `src/components/ui/Toast.module.css:9,119`, `src/app/dashboard/layout.tsx:29,32` | **279 valores literales** de color (`#hex`, `rgb()`, `rgba()`, `hsl()`) distribuidos en **36 de 65 archivos `.css`**, además de colores inline en TSX (`TechnicianMetrics.tsx:46-174`). |
| Medidas, sombras y radios con tokens | **Cumple a medias** | `src/components/ui/Button.module.css:17,209`, `src/components/ui/Card.module.css:16-18`, `src/components/ui/DataTable.module.css:11` | Existen **172 `border-radius`** y **41 `box-shadow`** con valores fijos en `.module.css` en vez de `var(--radius-*)` / `var(--shadow-*)`. |
| Capas de tokens (base → semántico → componente) | **Cumple a medias** | `src/app/globals.css:6-284`, `src/app/globals.css:1392,1745` | Tiene tokens base y semánticos (`--color-surface`, `--color-text-*`), pero faltan tokens por componente, hay alias heredados (`--bg-primary`, `--card-bg`) y se usa `--color-text-muted` en `:1392` y `:1745` sin estar definido en ningún tema. |
| Uso de `@layer` en CSS | **No cumple** | `src/app/globals.css:1-1817` | **0 reglas `@layer`**; las utilidades globales (`.flex`, `.p-4`, etc.) y estilos base compiten sin orden explícito de cascada. |
| Tema claro y oscuro completos | **No cumple** | `src/app/globals.css:291-584,864,1741`, `src/components/ui/Card.module.css:26-34`, `src/components/ui/Modal.module.css:71-86` | Hay 3 temas (`light`, `dark`, `dark-colorblind`), pero `[data-theme="dark-colorblind"]` queda fuera de los selectores oscuros en `.glassCard`, `Card.module.css`, `Modal.module.css`, `Badge.module.css` y `@media (prefers-contrast: high)`. |
| Controles repetidos fuera de `ui/` | **No cumple** | `src/app/dashboard/layout.tsx:24-49`, `src/app/dashboard/invoices/InvoicesClient.tsx:155-169`, `src/app/dashboard/invoices/[id]/InvoiceDetailClient.tsx:209-256`, `src/app/dashboard/parts/PartsClient.tsx:25-68` | **77 `<button>`** (en 38 archivos), **106 `<input>`** (en 43 archivos) y **22 `<select>`** (en 19 archivos) hechos a mano; además `PartsClient.tsx` usa clases Tailwind inexistentes (`text-red-600`, `text-green-600`). |
| Estados en componentes base (`ui/`) | **Cumple a medias** | `src/components/ui/Button.tsx:23,52-55`, `src/components/ui/Input.tsx:42-50`, `src/components/ui/DataTable.tsx:88-117`, `src/components/ui/Card.module.css:5-53` | `Button` tiene `disabled` y `isLoading`; `Input`/`Select`/`Textarea` tienen `error`/`disabled`; `DataTable` tiene `loading`/`empty`. Faltan estados visuales unificados de foco/error/loading en `SearchInputGroup` y varios botones nativos fuera de `ui/`. |
| Iconos `lucide-react` consistentes | **Cumple a medias** | `src/app/dashboard/layout.tsx:43-47`, `src/components/ui/ThemeSwitcher.tsx:8-11,137,180`, `src/components/tickets/TicketActions.tsx:250-282`, `src/app/dashboard/customers/CustomerSearchFilters.tsx:44-63` | Cuando se usa `lucide-react` sí se importa por nombre, pero quedan **25 `<svg>` inline manuales** en 13 archivos y emojis como iconos (`📷`, `📄`, `🖨️`, `🌓`, `📥`) en botones de UI (`TicketActions.tsx`, `ExportButton.tsx:34`, `ThemeSwitcher.tsx`). |

---

## 2. Liquid Glass

| Aspecto | Estado | Evidencia (`archivo:línea`) | Qué falta / Hallazgo |
|---|---|---|---|
| Cantidad y apilamiento de `backdrop-filter` | **No cumple** | `src/components/dashboard/Sidebar.module.css:14,173`, `src/components/ui/Card.module.css:13`, `src/components/ui/DataTable.module.css:9,105`, `src/components/ui/Badge.module.css:16`, `src/components/ui/Modal.module.css:8` | Hay **51 reglas `backdrop-filter`** (91 líneas con `-webkit-`) en 23 archivos. Se apilan **3 a 5 capas** simultáneas (Sidebar → enlace activo → Card → DataTable → fila hover → Badge → Modal). |
| Respaldo `@supports not (...)` con fondo sólido | **No cumple** | `src/app/globals.css:853,865`, `src/components/ui/Card.module.css:9,31`, `src/components/ui/DataTable.module.css:8-9` | Solo **2 archivos** tienen `@supports not (backdrop-filter: ...)`. Las otras **47 declaraciones** no tienen respaldo ni fondo semiopaco garantizado. |
| `prefers-reduced-transparency`, `prefers-contrast`, `prefers-reduced-motion` | **Cumple a medias** | `src/app/globals.css:1689-1817` | Existen `prefers-reduced-motion: reduce` (`:1689`) y `prefers-contrast: high` (`:1716`), pero **`prefers-reduced-transparency` no existe (0 ocurrencias)** en todo `src/`. |
| Contraste de texto (4.5:1 normal / 3:1 grande) | **No cumple** | `src/app/page.module.css:237,655,711`, `src/app/tickets/status/status.module.css:111-113`, `src/components/dashboard/TechnicianMetrics.tsx:134` | Lighthouse reportó fallos reales de contraste en producción: **2.04:1** en `.searchBtn` y `.bannerBtn` de `/` (`#f9fafb` sobre `#38bdf8`), **3.3:1** en `.footerBrandDesc` de `/`, **3.24:1** en `.searchButton` de `/tickets/status` y **2.45:1** en emails de `TechnicianMetrics.tsx` (`#94a3b8` sobre `#f9fafb`). |

---

## 3. Accesibilidad

| Aspecto | Estado | Evidencia (`archivo:línea`) | Qué falta / Hallazgo |
|---|---|---|---|
| `Modal` (`<dialog>`, foco, Esc, retorno de foco) | **Cumple a medias** | `src/components/ui/Modal.tsx:45-136`, `src/app/dashboard/invoices/[id]/InvoiceDetailClient.tsx:208-279` | `Modal` gestiona foco inicial, focus trap, `Escape` y devuelve el foco, pero usa `<div role="dialog">` con `aria-labelledby="modal-title"` fijo (colisión si hay 2 modales) en lugar de `<dialog>`. Además `InvoiceDetailClient.tsx:208` implementa un modal manual sin `role="dialog"`, sin trap de foco ni `Escape`. |
| `Select` (teclado, roles, etiqueta) | **Cumple a medias** | `src/components/ui/Select.tsx:49-66` | Usa `<select>` nativo (accesible por teclado y con `<label htmlFor>` + `aria-describedby`), pero no soporta búsqueda, agrupación rica ni estilizado consistente entre navegadores como un componente headless (React Aria / Radix / Base UI). |
| `DataTable` (`aria-sort`, `<th scope>`, teclado, virtualización) | **Cumple a medias** | `src/components/ui/DataTable.tsx:58-65,95-100` | Tiene `<th scope="col">` y `aria-sort`, pero `onClick` está directo sobre `<th>` (sin `<button>` ni `onKeyDown` Enter/Espacio: **no se puede ordenar con teclado**). Las filas con `onRowClick` tampoco son navegables con teclado. No hay virtualización. |
| Gráficas con alternativa en texto y sin depender solo del color | **No cumple** | `src/components/dashboard/TicketsByStatusChart.tsx:64-85`, `src/app/dashboard/reports/ReportsCharts.tsx:13-56`, `src/components/dashboard/TechnicianMetrics.tsx:43-181` | `TechnicianMetrics` sí incluye tabla debajo del gráfico, pero `TicketsByStatusChart` (Dashboard), `FinanceHistoryChart` y `TicketsByStatusChart` (Reportes) y las gráficas de `TemplateAnalyticsClient.tsx` **no tienen resumen en texto, tabla alterna ni `aria-label`/descripción accesible**. |
| Formularios (`<label>`, `aria-describedby`, `aria-live`) | **Cumple a medias** | `src/components/ui/Input.tsx:34-56`, `src/app/dashboard/reports/ReportsClient.tsx:56,65`, `src/app/dashboard/invoices/InvoicesClient.tsx:154,164`, `src/app/dashboard/invoices/[id]/InvoiceDetailClient.tsx:220,234,248` | Los componentes de `ui/` sí enlazan `<label>` + `aria-describedby` + `role="alert"`, pero múltiples formularios fuera de `ui/` tienen `<label>` sin `htmlFor` ni `id` asociado (`ReportsClient`, `InvoicesClient`, `InvoiceDetailClient`, `CustomerSearchFilters.tsx:30`). |
| Foco visible y zonas táctiles ≥ 44×44 px | **Cumple a medias** | `src/app/globals.css:679-683`, `src/components/ui/Button.module.css:194-205`, `src/components/ui/Modal.module.css:47-57`, `src/app/dashboard/page.tsx:252-338` | `:focus-visible` global existe, pero `Button` `.baseSize` mide `40px` (`2.5rem`), `.sm` mide ~`28px` y `.closeButton` de `Modal` mide ~`32px` (menores a `44×44px`). Además `/dashboard` falla orden de encabezados en Lighthouse (`h1`→`h3` en `StatCard.tsx:40` y `h2`→`h4` en `UrgentTicketsWidget.tsx`). |
| Auditoría `axe` con Playwright | **No medido** | `package.json:95-123` | `@axe-core/playwright` no está instalado (se solicita aprobación en el punto de decisiones para agregarlo en Etapa 2). |

---

## 4. Rendimiento

| Aspecto | Estado | Evidencia (`archivo:línea`) | Qué falta / Hallazgo |
|---|---|---|---|
| Carga bajo demanda de librerías pesadas | **No cumple** | `src/components/dashboard/TicketsByStatusChart.tsx:3`, `src/components/dashboard/TechnicianMetrics.tsx:3`, `src/app/dashboard/settings/service-templates/analytics/TemplateAnalyticsClient.tsx:7-21`, `src/lib/password-utils.ts:2` | `ReportsClient.tsx` sí usa `next/dynamic` para `recharts` y `TicketActions`/`Ticket80mm` usan `import()` para `jspdf`/`html2canvas`/`qrcode`, **pero** `/dashboard` y `/dashboard/settings/service-templates/analytics` importan `recharts` estáticamente (`441 KB`). Peor aún: `CreateUserForm.tsx:10` y `ChangePasswordForm.tsx:6` importan `password-utils.ts` (que importa `crypto` de Node) arrastrando **526 KB** de polyfills al navegador, y 12 componentes cliente importan enums de `@prisma/client` sin `import type` arrastrando **57 KB** extra. |
| Dos librerías de PDF | **Cumple a medias** | `src/app/api/tickets/[id]/pdf/*/route.tsx`, `src/app/api/invoices/[id]/pdf/route.tsx`, `src/components/tickets/TicketActions.tsx:74,132` | `@react-pdf/renderer` genera 4 PDFs en servidor (Route Handlers: `work-order`, `delivery-receipt`, `half-letter`, `invoice`), mientras `jspdf` + `html2canvas` se usan solo en cliente para el ticket térmico de `80mm` (`TicketActions.tsx`). Se propone unificar en `@react-pdf/renderer` vía Route Handler. |
| Páginas o layouts `'use client'` reducibles | **Cumple a medias** | `src/app/login/page.tsx:1`, `src/app/forgot-password/page.tsx:1`, `src/app/reset-password/page.tsx:1`, `src/app/dashboard/parts/create/page.tsx:1` | Los layouts principales (`RootLayout`, `DashboardLayout`) son Server Components, pero 5 páginas completas (`login`, `forgot-password`, `reset-password`, `parts/create`, `~offline`) son `'use client'` en lugar de delegar solo el formulario interactivo. |
| `Suspense` y `loading.tsx` | **No cumple** | `src/app/tickets/status/[id]/loading.tsx`, `src/app/dashboard/page.tsx:67-191` | Solo existe **1 `loading.tsx`** en toda la app y **ninguno dentro de `/dashboard/**`**. Solo 5 archivos usan `Suspense`; `/dashboard/page.tsx` bloquea toda la página esperando 10 consultas en paralelo antes de enviar HTML. |
| `"use cache"` y `cacheLife` | **No cumple** | `src/app/` (búsqueda en todo `src/`) | **0 usos** de `"use cache"` o `cacheLife` (por ejemplo, para catálogos de plantillas activas o configuración de taller que cambian poco). |
| Convenciones Next 16 (`proxy.ts` y `await params/searchParams`) | **Cumple** | `src/proxy.ts:99`, `src/app/dashboard/**/page.tsx`, `src/app/tickets/status/page.tsx:20` | Usa `src/proxy.ts` (sin `middleware.ts`) y todas las páginas servidor esperan `params` y `searchParams` con `await`. |
| React Compiler (`reactCompiler: true`) | **No cumple** | `next.config.base.ts:27-62` | No está activado (`reactCompiler: true` ausente). Además `DataTable.tsx:32` tiene un comentario `eslint-disable-next-line react-hooks/incompatible-library` por TanStack Table v8. |
| Tema sin parpadeo (FOUC) desde servidor | **No cumple** | `src/app/layout.tsx:103,141`, `src/components/ThemeInit.tsx:24-30`, `src/contexts/ThemeContext.tsx:34-104` | `ThemeInit` inyecta el `<script>` dentro de `useEffect` (después de hidratar), el `<html>` no trae `data-theme` desde el servidor vía cookie ni `color-scheme` / `light-dark()`. |
| Tablas con paginación, orden y filtros en `searchParams` | **Cumple a medias** | `src/app/dashboard/tickets/page.tsx`, `src/app/dashboard/customers/page.tsx`, `src/app/dashboard/parts/page.tsx`, `src/app/dashboard/invoices/InvoicesClient.tsx:34-35`, `src/app/dashboard/pos/history/SalesHistoryClient.tsx:69-70`, `src/components/ui/DataTable.tsx:30` | Tickets, Clientes, Repuestos y Notificaciones sí leen filtros/página de `searchParams`, pero **Facturas, Historial POS, Cotizaciones, Devoluciones y Usuarios** filtran/paginan solo en estado local (`useState`), y el ordenamiento de `DataTable` (`sorting`) nunca se refleja en la URL. |

---

## 5. Server Actions y formularios

> [!CAUTION]
> **Hallazgos graves de seguridad (acción requerida):** se encontraron Server Actions exportadas en archivos `'use server'` sin validación de sesión ni aislamiento real de tenant (detalle abajo).

| Aspecto | Estado | Evidencia (`archivo:línea`) | Qué falta / Hallazgo |
|---|---|---|---|
| Revisión de sesión y permisos en cada action | **No cumple** | `src/lib/service-template-actions.ts:50-54`, `src/lib/notifications.ts:104-178`, `src/lib/audit-actions.ts:30-175`, `src/lib/actions/part-actions.ts:52`, `src/lib/credit-note-actions.ts:40,80,93`, `src/lib/quotation-actions.ts:77-137`, `src/lib/cash-register-actions.ts:184` | **Crítico (sin sesión):** `validateTemplateStock(templateId, tenantId)` acepta cualquier `tenantId` sin sesión; `createNotification`, `getUnreadNotifications`, `markNotificationAsRead`, `markAllNotificationsAsRead` en `notifications.ts` aceptan `userId`/`tenantId` sin `auth()`; `createSession`, `endSession`, `updateSessionActivity`, `checkSuspiciousActivity` y `logAction` (con `details.tenantId`) no validan sesión/pertenencia; `getAuditLogs` (`audit-actions.ts:161`) permite a un `ADMIN` de un tenant consultar logs de otro `tenantId` y a un `VIEWER` ver los de su propio tenant.<br>**RBAC incompleto:** `updatePart`, `createCreditNote`, `processRefund`, `cancelCreditNote`, `updateQuotationStatus`, `convertQuotationToSale`, `duplicateQuotation`, `deleteQuotation` y `generateCashCutAction` no bloquean al rol `VIEWER`. |
| Validación con Zod en servidor | **Cumple a medias** | `src/lib/actions/ticket-actions.ts:155`, `src/lib/actions/auth-actions.ts:57,118`, `src/lib/quotation-actions.ts:77,107,118`, `src/lib/invoice-actions.ts:127`, `src/lib/credit-note-actions.ts:93` | La mayoría usa Zod, pero faltan esquemas en `requestPasswordReset`, `resetPassword`, `updateQuotationStatus`, `duplicateQuotation`, `deleteQuotation`, `cancelInvoice`, `cancelCreditNote`, `deleteCustomer`, `deletePart` y `deleteUser`. |
| Esquemas compartidos cliente y servidor | **No cumple** | `src/app/dashboard/customers/create/CreateCustomerForm.tsx`, `src/app/dashboard/parts/create/page.tsx`, `src/app/dashboard/tickets/create/SimpleTicketForm.tsx` | Solo **2 formularios** (`CreateUserForm`, `ChangePasswordForm`) importan `PASSWORD_POLICY` desde `password-utils.ts` (causando la fuga de `crypto`); ninguno valida en el cliente con los esquemas de `src/lib/schemas.ts`. |
| Límite de peticiones en acciones sensibles | **Cumple a medias** | `src/lib/actions/auth-actions.ts:35,63,129`, `src/lib/actions/ticket-actions.ts:69,91`, `src/lib/user-actions.ts:348` | Tienen rate limit `login`, `forgot-password`, `reset-password`, `changePassword`, `searchTicket` y `publicCustomerApproval`, pero falta en acciones administrativas sensibles (`createUser`, `resetPassword` de admin en `user-actions.ts:270`, `deleteUser`, exportaciones o acciones públicas de creación/pago). |
| Errores por campo con `useActionState` y prevención de doble envío (`useFormStatus`) | **Cumple a medias** | `src/app/dashboard/customers/create/CreateCustomerForm.tsx:11,83`, `src/lib/actions/customer-actions.ts:28,57`, `src/app/dashboard/tickets/create/SimpleTicketForm.tsx:75`, `src/app/dashboard/invoices/[id]/InvoiceDetailClient.tsx:19` | `useActionState` se usa en 17 componentes (con `isPending`), **0 usos de `useFormStatus`**. Varias acciones (`createCustomer`, `updateCustomer`, `createPart`, `updatePart`) devuelven solo `message` general sin `errors` por campo para `Input`. |

---

## 6. PDF y QR

| Aspecto | Estado | Evidencia (`archivo:línea`) | Qué falta / Hallazgo |
|---|---|---|---|
| Generación de PDF (navegador vs servidor) | **Cumple a medias** | `src/app/api/tickets/[id]/pdf/*/route.tsx`, `src/app/api/invoices/[id]/pdf/route.tsx`, `src/components/tickets/TicketActions.tsx:74,132` | Facturas, orden de ingreso, media carta y entrega se generan limpiamente en servidor (`@react-pdf/renderer`), pero el ticket térmico 80mm captura el DOM en el navegador con `html2canvas` + `jspdf` (`~755 KB` combinados). |
| `html2canvas` con `backdrop-filter`, `color-mix` u `oklch` | **Cumple a medias** | `src/components/tickets/Ticket80mm.module.css:8-18`, `src/components/tickets/TicketActions.tsx:76-82` | `Ticket80mm.module.css` usa `#ffffff` y `#000000` fijos (sin `backdrop-filter` ni `oklch` en ese nodo), pero no aplica una clase de exportación explícita que aísle estilos heredados ni limpia el estado si cambia el tema. |
| PDFs en tema claro y oscuro | **Cumple** | `src/components/pdf/WorkOrderPDF.tsx:31-36`, `src/components/tickets/Ticket80mm.module.css:10-14` | Los PDFs de servidor usan estilos fijos fondo blanco / texto oscuro y `Ticket80mm` fuerza `background: #ffffff; color: #000000`. |
| QR con datos del usuario sin limpiar | **Cumple a medias** | `src/components/tickets/Ticket80mm.tsx:128-132` | Solo codifica `${base}/tickets/status/${ticket.id}`, pero `baseUrl` (prop opcional) y `ticket.id` no pasan por validación/encoding (`encodeURIComponent(ticket.id)` y validación de URL) antes de pasarlos a `QRCode.toDataURL`. |

---

## 7. PWA y offline (Serwist)

| Aspecto | Estado | Evidencia (`archivo:línea`) | Qué falta / Hallazgo |
|---|---|---|---|
| Caché del Service Worker y datos privados | **No cumple** | `src/app/sw.ts:20`, `node_modules/@serwist/turbopack/src/index.worker.ts:186-255` | **Riesgo de privacidad/fuga local:** `sw.ts` usa `defaultCache` directo, que cachea por 24 horas todas las peticiones `GET /api/*` (excepto `/api/auth/*`), todos los `RSC` payloads (`pages-rsc`, `pages-rsc-prefetch`) y páginas HTML de `/dashboard/**` con información privada de clientes, tickets y caja. |
| Pantalla "sin conexión" | **Cumple** | `src/app/sw.ts:21-30`, `src/app/~offline/page.tsx:5-44` | Existe fallback offline en `/~offline` precacheado en el build (`status=200`). |
| Aviso de "hay una versión nueva" | **No cumple** | `src/components/PWAProvider.tsx:30-34`, `src/app/sw.ts:17-18` | `sw.ts` activa `skipWaiting: true` y `clientsClaim: true` silenciosamente sin notificar al usuario ni ofrecer botón de recarga controlada (riesgo de errores de Server Actions desfasadas entre despliegues, como el observado en logs de producción). |
| Captura offline y cola de envío pendiente | **No aplica / No existe** | `src/` | No existe captura de datos offline ni cola en IndexedDB actualmente; todas las mutaciones asumen conexión. |

---

## 8. Calidad

| Aspecto | Estado | Evidencia (`archivo:línea`) | Qué falta / Hallazgo |
|---|---|---|---|
| Vitest / Testing Library, Playwright, Storybook | **Cumple a medias** | `package.json:37,97-101,122`, `tests/e2e/*.spec.ts` | Existen Vitest + Testing Library (629 pruebas unitarias/componentes) y 11 specs Playwright E2E, pero **no hay Storybook** ni pruebas automatizadas de **axe** en Playwright ni `stylelint`. |
| `error.tsx` y `not-found.tsx` por sección | **No cumple** | `src/app/error.tsx`, `src/app/global-error.tsx`, `src/app/dashboard/error.tsx`, `src/app/not-found.tsx`, `src/app/tickets/status/[id]/not-found.tsx` | Faltan `error.tsx` y `not-found.tsx` en las secciones clave del dashboard (`tickets`, `pos`, `invoices`, `customers`, `parts`, `reports`, `users`, `settings`). |
| Validación de variables de entorno con Zod al arrancar | **No cumple** | `src/instrumentation.ts:1-13`, `src/app/layout.tsx:17`, `src/proxy.ts:27-28` | **No existe** esquema Zod que valide `env` al arranque; cada archivo lee `process.env[...]` con fallbacks dispersos. |
| CSP con nonce y encabezados de seguridad | **Cumple a medias** | `next.config.base.ts:9-25,64-97` | Incluye `HSTS`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` y `frame-ancestors`, pero la CSP usa **`'unsafe-inline'` en `script-src` y `style-src` sin `nonce`** (documentada en `next.config.base.ts:6`). |
| Monitoreo de errores y `web-vitals` | **Cumple** | `src/instrumentation.ts:13`, `src/instrumentation-client.ts:1-13`, `src/app/layout.tsx:7-8,149-150` | Sentry activo en cliente, servidor y edge (`onRequestError`, `onRouterTransitionStart`) más `@vercel/speed-insights` (Core Web Vitals) y `@vercel/analytics`. *(Nota: en `next start` local `/_vercel/*` devuelve 404).* |

---

## 3. Lista de mejoras ordenada por impacto y esfuerzo

| Orden | Área | Mejora propuesta | Impacto | Esfuerzo |
|---:|---|---|---|---|
| 1 | Seguridad / Actions | Blindar Server Actions sin sesión o sin tenant (`validateTemplateStock`, `notifications.ts`, `audit-actions.ts`), corregir `getAuditLogs` multi-tenant/RBAC, bloquear `VIEWER` en mutaciones faltantes y añadir Zod + rate limit faltantes | **Alto** | Medio |
| 2 | PWA / Seguridad | Excluir rutas `/dashboard/**` y `/api/**` privadas del runtime caching de Serwist (`sw.ts`) + agregar banner de "Nueva versión disponible" en `PWAProvider` | **Alto** | Bajo |
| 3 | Build / TS | Corregir el error preexistente `TS2459` (`export type TenantDb` en `CreateBatchTicketsUseCase.ts:16`) para que `tsc --noEmit` y `next build` pasen | **Alto** | Bajo |
| 4 | Bundle / Rendimiento | Separar `PASSWORD_POLICY` puro (sin `crypto`) para eliminar **526 KB** de polyfills Node; usar `import type` para enums de `@prisma/client` (**-57 KB** en 6 rutas); aplicar `next/dynamic` a `TicketsByStatusChart`, `TechnicianMetrics` y `TemplateAnalyticsClient` (**-441 KB** de Recharts en carga inicial) | **Alto** | Bajo |
| 5 | PDF / Bundle | Mover la generación del ticket térmico 80mm a un Route Handler con `@react-pdf/renderer` (o aislar clase de exportación sin glass) y retirar `jspdf` + `html2canvas` si apruebas dejar 1 librería (**-755 KB** en `ticket80mm`) | **Alto** | Medio |
| 6 | Caché y Suspense | Añadir `loading.tsx` por sección en `/dashboard/**`, envolver widgets pesados del dashboard en `<Suspense>` y aplicar `"use cache"` + `cacheLife` en datos semi-estáticos | **Alto** | Medio |
| 7 | Accesibilidad / Contraste | Corregir contrastes fallidos en `/`, `/tickets/status` y `TechnicianMetrics` (2.04:1–3.3:1 → ≥4.5:1), orden de encabezados (`StatCard` `h2`, `UrgentTicketsWidget` `h3`), ordenación por teclado en `DataTable`, migración de `Modal` a `<dialog>` con `useId()`, tabla/resumen textual en gráficas, etiquetas `<label htmlFor>` faltantes y `Select` accesible | **Alto** | Medio |
| 8 | Tema sin parpadeo | Guardar preferencia de tema en cookie, leerla en servidor en `RootLayout` para renderizar `data-theme` desde el primer HTML y añadir `color-scheme` + soporte completo a `dark-colorblind` | **Medio** | Bajo |
| 9 | React Compiler | Activar `reactCompiler: true` en `next.config.base.ts` y validar `DataTable` (`"use no memo"` si TanStack Table v8 lo requiere) | **Medio** | Bajo |
| 10 | Liquid Glass | Añadir `@supports not (backdrop-filter: ...)` con respaldo sólido, `@media (prefers-reduced-transparency: reduce)` y reducir capas apiladas (`tr:hover`, `Badge`) | **Medio** | Medio |
| 11 | Tablas con URL | Mover filtros/paginación/orden de `Invoices`, `POS History`, `Quotations`, `Returns`, `Users` y `DataTable` a `searchParams` | **Medio** | Medio |
| 12 | Tokens CSS y Calidad | Organizar `globals.css` con `@layer`, definir `--color-text-muted`, extraer colores/radios/sombras sueltos a tokens, validar `env` con Zod al arranque, añadir `error.tsx`/`not-found.tsx` por sección, `stylelint` y CSP con nonce en `proxy.ts` | **Medio** | Alto |
| 13 | Pruebas y Docs | Añadir tests de `ui/` con Testing Library + Playwright con `@axe-core/playwright` (y Storybook si lo apruebas) | **Medio** | Alto |

---

## 4. Riesgos, supuestos y dudas que requieren tu decisión

1. **Riesgos críticos descubiertos en Etapa 1:**
   - `validateTemplateStock` (`src/lib/service-template-actions.ts:50`), `createNotification` / `getUnreadNotifications` / `markNotificationAsRead` / `markAllNotificationsAsRead` (`src/lib/notifications.ts:104-178`) y `createSession` / `endSession` / `updateSessionActivity` / `checkSuspiciousActivity` / `logAction` (`src/lib/audit-actions.ts:30-175`) son Server Actions públicas invocables sin sesión y aceptan `tenantId`/`userId` del cliente.
   - `getAuditLogs` (`src/lib/audit-actions.ts:161`) permite que un `ADMIN` de un tenant consulte logs de otro `tenantId`.
   - `sw.ts` (`defaultCache`) guarda datos privados de `/api/*` y `/dashboard/*` en Cache Storage del navegador.
   - `master` tiene actualmente 1 error TypeScript (`TS2459` en `src/use-cases/index.ts:40`) que bloquea `next build`.
   - Tus cambios previos sin confirmar de `master` (22 archivos modificados + 4 rutas nuevas de adjuntos de tickets) quedaron resguardados en `git stash` (`wip-antes-de-auditoria-frontend`) para auditar sobre una rama limpia.

2. **Decisiones pendientes antes de ejecutar la Etapa 2 (Reglas 5 y 6):**
   - **Librería única de PDF:** actualmente coexisten `@react-pdf/renderer` (servidor, 4 documentos) y `jspdf` + `html2canvas` (cliente, solo `Ticket80mm`). ¿Apruebas generar también el ticket de `80mm` en servidor con `@react-pdf/renderer` (vía Route Handler) y **quitar** `jspdf` y `html2canvas` (ahorro ~755 KB) — o prefieres conservar descarga PNG en cliente con `html2canvas-pro`?
   - **Librería base sin estilos para `Select`:** para hacer `Select` accesible y estilizable de forma consistente, ¿qué prefieres instalar como dependencia de runtime: **Base UI** (`@base-ui-components/react`, ~12-18 KB gzip), **Radix UI Select** (`@radix-ui/react-select`, ~15-20 KB gzip) o **React Aria** (`react-aria-components`, ~25-35 KB gzip), o prefieres mantener `<select>` nativo mejorado?
   - **Herramientas de desarrollo (`devDependencies`, 0 KB en producción):** ¿apruebas instalar `@axe-core/playwright` (~630 KB) para auditoría automática WCAG en Playwright, y `stylelint` + `stylelint-config-standard` (~12 MB en `node_modules`) para bloquear valores CSS sueltos?
   - **Storybook (paso 14):** ¿quieres que instalemos Storybook para el design system en Etapa 2 o lo omitimos?
   - **CSP con nonce:** pasar de CSP estática en `next.config.base.ts` a nonce dinámico por petición en `src/proxy.ts` obliga a que las rutas sean dinámicas; ¿confirmas que deseas migrar a nonce dinámico (actualmente las 9 rutas públicas estáticas pasarían a dinámicas) o mantener la CSP actual?
