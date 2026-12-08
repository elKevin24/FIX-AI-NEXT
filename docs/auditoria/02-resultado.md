# Etapa 3 — Resultado Final de Verificación Frontend (`FIX-AI-NEXT`)

- **Fecha:** `2026-12-05`
- **Rama:** `audit/mejoras-frontend`
- **Commit evaluado del código:** `f7ead30` *(Etapa 2 cerró en `79cce97`, la verificación de Etapa 3 ajustó `d6eac8b`/`5d0f2f1` + informe `bacfe71`, y los pendientes cerrados se integraron en `8e9aafa`, `1c436e4`, `963d7e3` y `f7ead30`)*
- **Stack verificado:** `Next.js 16.5.0` (Turbopack), `React 19.3.0`, `@serwist/turbopack 9.5.12`, `Lighthouse 13.7.0`, `@playwright/test 1.65.2`, `@axe-core/playwright 4.14.1`, `stylelint 18.2.0`, `vitest 4.1.11`.
- **Documentos de referencia:** [00-linea-base.md](./00-linea-base.md) (Etapa 0) y [01-informe.md](./01-informe.md) (Etapa 1).

---

## 1. Resumen en palabras simples

Después de aplicar las mejoras de la auditoría y corregir los últimos detalles detectados durante las pruebas en servidor de producción, la aplicación quedó en un estado mucho más limpio, seguro y estable:

- **El código compila y pasa todas las revisiones automáticas:** el error de TypeScript que bloqueaba el build en la línea base (`TS2459`) quedó resuelto (`0` errores), `ESLint` y `Stylelint` (ampliado a todo `src/components/**/*.css` y `src/app/globals.css`) pasan con `0` errores, y las `649` pruebas ejecutables de Vitest pasan sin fallos.
- **El navegador descarga menos JavaScript innecesario:** se eliminaron del código del navegador `password-utils.ts` (`crypto`), `@prisma/client`, `jspdf` y `canvg`, y las gráficas de `recharts` ahora cargan bajo demanda con `next/dynamic`. En total, la carpeta de chunks en disco bajó de **`3,781.9 KB` a `2,811.82 KiB` (`-25.7%`)** y el precaché de Serwist bajó de **`4827.03 KiB`** a **`3865.28 KiB` (`120` entradas)**. En la medición completa de producción (`5d0f2f1`), `/serwist/sw.js` bajó de **`119,725` bytes a `48,085` bytes (`-59.8%`)**.
- **Accesibilidad y estabilidad visual al 100% en las mediciones:** las **10 de 10** corridas de Lighthouse (móvil y escritorio sobre `/`, `/login`, `/tickets/status`, `/dashboard` y `/dashboard/tickets`) alcanzaron **`Accessibility = 100`** y **`CLS = 0`** (sin saltos visuales mientras cargan los bloques del dashboard). Además, las **8 rutas** auditadas con `@axe-core/playwright` (`a11y.spec.ts`) pasaron con `0` violaciones críticas o serias.
- **Privacidad y modo sin conexión comprobados en Chromium real:** el Service Worker ya no guarda páginas ni respuestas privadas (`/api/*`, `/dashboard*`, `/tickets/status/*`, `/login` tienen `0` entradas en Cache Storage), muestra `/~offline` cuando no hay red en rutas públicas no visitadas antes, y ya no recarga la página por sorpresa en la primera visita del usuario.

---

## 2. Tabla completa Antes / Después (Etapa 0 vs Etapa 3 final)

| Categoría | Antes — Línea Base (Etapa 0) | Después — Verificación Final (`f7ead30`) | Cambio / Observación |
|---|---|---|---|
| `npx tsc --noEmit` | **1 error** (`TS2459` en `src/use-cases/index.ts:40`) | **0 errores** | Resuelto; desbloquea `next build` |
| `npm run lint` (`eslint .`) | **0 errores, 1 advertencia** (`tests/e2e/auth.setup.ts:18:3`) | **0 errores, 1 advertencia** (`tests/e2e/auth.setup.ts:18:3`) | Sin regresiones (`security/detect-non-literal-fs-filename`) |
| `npm run lint:css` (`stylelint`) | **No instalado** | **0 errores, 0 advertencias** (`stylelint 18.2.0`) | Vigila todo `src/components/**/*.css` y `src/app/globals.css` |
| `npm test` (`vitest run`) | **75 pasadas / 3 omitidas (78 suites)**; **629 pasadas / 5 omitidas (634 total)** en `15.45s` | **80 pasadas / 3 omitidas (83 suites)**; **649 pasadas / 5 omitidas (654 total)** en `15.09s` | **+5 suites / +20 pruebas** nuevas pasando; las 3 suites omitidas son de integración/BD saltadas |
| Archivos `'use client'` en `src/` | **100 archivos** | **112 archivos** (`109` en línea 1 + `3` en líneas 2, 8 y 11 tras JSDoc/comentarios) | **+12 archivos** por `error.tsx` por sección (`8`), `SectionFeedback`, `SubmitButton`, `DashboardChartsLazy` y `useUrlTableState` *(ver desglose abajo)* |
| `npm run build` (`next build`) | Fallaba en `tsc`; modo experimental dio **79 rutas** (`9 ○`, `2 ●`, `68 ƒ`), `50` páginas | **Código de salida `0`**, **`50/50`** páginas, **`80` rutas** (`2 ○`, `2 ●`, `76 ƒ`, `Proxy`) | Build limpio completo; `+1` ruta (`/api/tickets/[id]/pdf/ticket80mm`) y rutas bajo `RootLayout` como `ƒ` por cookie de tema |
| Precaché Serwist (`next build`) | **111 entradas (`4827.03 KiB`)** | **120 entradas (`3865.28 KiB`)** | **`-961.75 KiB`** en precaché |
| Archivo `/serwist/sw.js` servido | **119,725 bytes** (`200`) | **48,085 bytes** (`200`, medido en `5d0f2f1`) | **`-71,640 bytes` (`-59.8%`)** |
| JS inicial compartido (`build-manifest.json`) | **736.7 KB** (`7` chunks) | **736.71 KiB** (`754,396` bytes / `754.40 KB`, `7` chunks) | Se mantiene estable el núcleo compartido |
| Totales `.next/static/chunks/` | **100 archivos**: `3,781.9 KB` JS + `290.9 KB` CSS | **109 archivos**: `87` JS (**`2,811.82 KiB`**) + `22` CSS (**`299.28 KiB`**) | **`-970.08 KiB` (`-25.7%`)** en JS total en disco |
| Lighthouse `Accessibility` (5 rutas × 2 modos) | `94`–`100` (fallos en `/`, `/tickets/status`, `/dashboard`; `/dashboard/tickets` escritorio sin auth) | **`100` en 10/10 corridas** (`failedA11y: []`, medido en `5d0f2f1`) | Todos los fallos de contraste, etiquetas y encabezados corregidos |
| Lighthouse `CLS` (5 rutas × 2 modos) | `0` *(respecto a Etapa 0 sin skeletons; en Etapa 2 tras añadir Suspense subió temporalmente a `0.379`/`0.115` antes del ajuste en `d6eac8b`)* | **`0` en 10/10 corridas** (medido en `5d0f2f1`) | Esqueletos y contenedores dinámicos alineados al tamaño real |
| Playwright E2E + `@axe-core/playwright` | `@axe-core/playwright` no instalado | **24 passed \| 4 skipped (`fixme`) \| 0 failed** (`5d0f2f1`) + **5/5 rutas públicas/dark con `0` violaciones** (`f7ead30`) | 0 fallos críticos o serios en accesibilidad (`/` en `dark` también pasa con `0` violaciones) |

*Detalle de las 3 suites omitidas en Vitest (5 pruebas): `tests/integration/neon-concurrency.integration.test.ts` (1), `tests/integration/tenant-prisma.integration.test.ts` (1) y `src/lib/actions-enhanced.test.ts` (3).*

---

## 3. Conteo de archivos `'use client'` (por qué pasó de `100` a `112`)

En un conteo rápido parecería que hubo más componentes de cliente, pero **ninguna página nueva ni lógica pesada se volvió innecesariamente cliente**. Los **12 archivos** adicionales respecto a la línea base (`100` → `112`) responden exactamente a piezas nuevas pedidas por la auditoría:

1. **+8** archivos `error.tsx` por sección dentro de `/dashboard/**` (`customers`, `invoices`, `parts`, `pos`, `reports`, `settings`, `tickets`, `users`), porque en Next.js App Router todo Error Boundary **debe** ser `'use client'`.
2. **+2** componentes compartidos en `src/components/ui/`: `SectionFeedback.tsx` (para las pantallas de error y "no encontrado") y `SubmitButton.tsx` (para estado pendiente automático con `useFormStatus()`).
3. **+1** contenedor `src/components/dashboard/DashboardChartsLazy.tsx` para cargar `TicketsByStatusChart` y `TechnicianMetrics` de forma diferida con `next/dynamic(..., { ssr: false })`.
4. **+1** hook `src/hooks/useUrlTableState.ts` para sincronizar búsqueda (con debounce), filtros, ordenamiento y paginación URL (`?page=`) de tablas con `searchParams`.

*(Nota: los 3 archivos con comentario o JSDoc antes de `'use client';` son `src/components/tickets/AttachmentsSection.tsx` en la línea 2, `src/components/tickets/Ticket80mm.tsx` en la línea 8 y `src/components/tickets/TicketActions.tsx` en la línea 11; los otros 109 tienen la directiva en la línea 1).*

| Categoría en `src/` | Cantidad (`f7ead30`) | Detalle |
|---|---:|---|
| Páginas App Router completas (`page.tsx`) | **5** | `src/app/dashboard/parts/create/page.tsx`, `src/app/forgot-password/page.tsx`, `src/app/login/page.tsx`, `src/app/reset-password/page.tsx`, `src/app/~offline/page.tsx` *(igual que en Etapa 0)* |
| Error boundaries (`error.tsx`, `global-error.tsx`) | **11** | Los `3` iniciales (`app/error.tsx`, `app/global-error.tsx`, `app/dashboard/error.tsx`) + `8` por sección en `dashboard/*` |
| Vistas/componentes de dominio (`src/app/dashboard/**` y `src/app/tickets/**`) | **48** | `*Client.tsx`, `*Form.tsx`, `*Modal.tsx`, `*Filters.tsx`, `*Section.tsx`, etc. *(igual que en Etapa 0)* |
| Otros bajo `src/app/**` (`src/app/design-system/**`) | **1** | `src/app/design-system/DesignSystemClient.tsx` |
| Componentes en `src/components/**` | **44** | Incluye **13** en `src/components/ui/`: `DataTable.tsx`, `ExportButton.tsx`, `Input.tsx`, `Modal.tsx`, `PaginationControls.tsx`, `SearchInputGroup.tsx`, `SectionFeedback.tsx`, `Select.tsx`, `SubmitButton.tsx`, `Textarea.tsx`, `ThemeSwitcher.tsx`, `Toast.tsx`, `ToastContainer.tsx` |
| Contextos (`src/context/**` y `src/contexts/**`) | **2** | `src/context/ToastContext.tsx`, `src/contexts/ThemeContext.tsx` |
| Hooks (`src/hooks/**`) | **1** | `src/hooks/useUrlTableState.ts` |
| **Total verificado** | **112** | `5 + 11 + 48 + 1 + 44 + 2 + 1 = 112` |

---

## 4. Build, chunks y análisis de bundle (`next build` + `next analyze`)

### 4.1 JS inicial compartido (`.next/build-manifest.json`, sin comprimir en disco)

`polyfillFiles` (`1`) + `rootMainFiles` (`6`) = **`7` chunks**, **`754,396` bytes** (**`736.71 KiB`** base 1024 / `754.40 KB` base 1000):

| Grupo | Chunk | Bytes | KiB (`÷1024`) | KB (`÷1000`) |
|---|---|---:|---:|---:|
| `polyfillFiles` | `static/chunks/0cz1d0mv5g_q7.js` | `112,594` | **109.96 KiB** | 112.59 KB |
| `rootMainFiles` | `static/chunks/3k1aq7pnyujrd.js` | `380,976` | **372.05 KiB** | 380.98 KB |
| `rootMainFiles` | `static/chunks/2yj9o9_1m_3bt.js` | `134,146` | **131.00 KiB** | 134.15 KB |
| `rootMainFiles` | `static/chunks/2w6zwe9y7zq99.js` | `48,162` | **47.03 KiB** | 48.16 KB |
| `rootMainFiles` | `static/chunks/430fe5p0q29te.js` | `47,302` | **46.19 KiB** | 47.30 KB |
| `rootMainFiles` | `static/chunks/3p6w1rw4elimv.js` | `19,105` | **18.66 KiB** | 19.11 KB |
| `rootMainFiles` | `static/chunks/turbopack-3y59_mw2e1prm.js` | `12,111` | **11.83 KiB** | 12.11 KB |
| **Total compartido** | **7 chunks** | **`754,396`** | **736.71 KiB** | **754.40 KB** |

### 4.2 Snapshot de referencia de chunks pesados (`5d0f2f1` en `npx next analyze export`)

En el snapshot completo de `next analyze` tomado en `5d0f2f1`, los `106` chunks únicos (`84` JS = `2,563.3 KiB`, `22` CSS = `298.5 KiB`) tienen este Top 15 *(en el cierre `f7ead30`, `.next/static/chunks/` totaliza `109` archivos: `87` JS = `2,811.82 KiB` y `22` CSS = `299.28 KiB` por la incorporación de `SubmitButton`, `useUrlPagination` y `PaginationControls` en tablas cliente)*:

| # | Tamaño | Comprimido | Chunk | Rutas | Qué contiene principalmente |
|---:|---:|---:|---|---:|---|
| 1 | **371.1 KiB** *(372.0 KiB en disco)* | 145.0 KiB | `static/chunks/3k1aq7pnyujrd.js` | 48 | `next` + React DOM (`235.3 KiB`), `@sentry/core` (`57.8 KiB`), `@sentry/browser` (`28.4 KiB`), `@sentry/browser-utils` (`25.8 KiB`), `@sentry/nextjs` (`11.0 KiB`), `web-vitals` (`8.5 KiB`) — *base compartida* |
| 2 | **340.5 KiB** | 153.8 KiB | `static/chunks/0lpbw83jrn09k.js` | 3 | `recharts` (`180.6 KiB`), `next/dist/compiled/buffer/index.js` (`22.1 KiB`), `@reduxjs/toolkit` (`19.4 KiB`), `es-toolkit` (`18.2 KiB`), `d3-shape` (`13.9 KiB`), `d3-scale` (`13.9 KiB`) — *solo **async** vía `next/dynamic` en 3 rutas de gráficas* |
| 3 | **193.7 KiB** | 44.3 KiB | `static/chunks/1hlxg4anqqi7l.js` | 1 | `html2canvas` (`193.7 KiB`) — *solo **async** bajo demanda en `/dashboard/tickets/[id]/ticket80mm`* |
| 4 | **130.9 KiB** *(131.0 KiB en disco)* | 54.1 KiB | `static/chunks/2yj9o9_1m_3bt.js` | 48 | `next` (`130.9 KiB`) — *router/módulos base compartidos* |
| 5 | **115.3 KiB** | 30.9 KiB | `static/chunks/2m0q_kuqz4s9u.css` | 47 | CSS agrupado de 32 `.module.css` (`tickets.module.css` `8.2 KiB`, `TechnicianCard.module.css` `7.2 KiB`, `SimpleTicketForm.module.css` `7.2 KiB`, `invoice-detail.module.css` `6.4 KiB`, `Button.module.css` `3.7 KiB`, etc.) |
| 6 | **110.0 KiB** | 38.5 KiB | `static/chunks/0cz1d0mv5g_q7.js` | 48 | `next` polyfills (`110.0 KiB`) |
| 7 | **100.4 KiB** *(101.3 KiB en disco)* | 32.4 KiB | `static/chunks/08efyxop4d3mc.js` | 2 | `zod` v4 (`99.8 KiB`), `src/lib/password-policy.ts` (`0.6 KiB`) — *sin `crypto` ni `buffer`* |
| 8 | **69.3 KiB** | 29.0 KiB | `static/chunks/0e5u-ptnzkvsv.js` | 1 | `src/app/dashboard/tickets/` (`28.2 KiB`), `next` (`14.8 KiB`), `TicketWorkflowActions.tsx` (`5.7 KiB`), diálogos de tickets |
| 9 | **52.7 KiB** *(52.8 KiB en disco)* | 13.8 KiB | `static/chunks/3qyut_0u7vndh.js` | 24 | `@tanstack/table-core` (`48.4 KiB`), `DataTable.tsx` (`2.7 KiB`), `@tanstack/react-table` (`0.6 KiB`), `lucide-react` (`0.5 KiB`) |
| 10 | **47.0 KiB** | 18.0 KiB | `static/chunks/2w6zwe9y7zq99.js` | 48 | `next` (`45.9 KiB`), `@swc/helpers` (`1.1 KiB`) |
| 11 | **46.2 KiB** | 21.5 KiB | `static/chunks/430fe5p0q29te.js` | 48 | `@sentry/core` (`42.2 KiB`), `@sentry/conventions` (`4.0 KiB`) |
| 12 | **41.6 KiB** | 7.5 KiB | `static/chunks/39e2ee4tqx7nj.css` | 47 | `src/app/globals.css` (`29.8 KiB`), fuente `inter` (`10.6 KiB`), `PWAProvider.module.css` (`1.2 KiB`) |
| 13 | **36.4 KiB** | 12.6 KiB | `static/chunks/32k08ba5ely7_.js` | 1 | `QuotationsClient.tsx` (`10.2 KiB`), `QuotationCreateModal.tsx` (`9.9 KiB`), `QuotationDetailModal.tsx` (`7.6 KiB`), `QuotationConvertModal.tsx` (`5.9 KiB`), `quotations.module.css` (`2.0 KiB`) |
| 14 | **33.3 KiB** | 16.6 KiB | `static/chunks/2iwczdyvrmjuk.js` | 1 | `lucide-react` (`5.9 KiB`), `ThemeSwitcher.tsx` (`4.1 KiB`), `Modal.tsx` (`3.1 KiB`), `GlobalSearch.tsx` (`2.8 KiB`), `PaginationControls.tsx` (`1.8 KiB`), `Select.tsx` (`1.7 KiB`) |
| 15 | **31.3 KiB** | 13.4 KiB | `static/chunks/1vgc8boy7ejiz.js` | 2 | `recharts` (`31.3 KiB`) — *async vía `next/dynamic`* |

### 4.3 Verificación de fugas al código del navegador

| Módulo o librería vigilada | En Etapa 0 | En Etapa 3 (`5d0f2f1`) |
|---|---|---|
| `src/lib/password-utils.ts` (`crypto`) | `101.3 KB` en `/dashboard/users/create` y `/dashboard/profile/change-password` | **0 ocurrencias** (reemplazado por `src/lib/password-policy.ts` + `zod`, `100.4 KiB` en `08efyxop4d3mc.js`) |
| `buffer` (polyfill de Node) | Chunk dedicado de `424.6 KB` (`2phv-d0vddp5-.js`) | **Eliminado de rutas de auth y usuarios**; solo quedan `22.1 KiB` (`next/dist/compiled/buffer/index.js`) dentro del chunk async de `recharts` (`0lpbw83jrn09k.js`) y `23.6 KiB` de `qrcode/lib/core/bit-buffer.js` en `ticket80mm` |
| `@prisma/client` | `57.0 KB` en navegador (`index-browser.js`) | **0 ocurrencias** en todos los chunks cliente |
| `jspdf` + `canvg` | `408.8 KB` + `152.2 KB` en `ticket80mm` | **0 ocurrencias** (PDF 80mm movido al servidor con `@react-pdf/renderer`; solo queda `html2canvas` `193.7 KiB` async para descarga PNG/Share) |
| `recharts` | Estático en `/dashboard` y `/dashboard/settings/service-templates/analytics` | **100% `next/dynamic` asíncrono** en `/dashboard`, `/dashboard/reports` y `/dashboard/settings/service-templates/analytics` |

### 4.4 Las 16 rutas de la línea base (`next analyze export`)

> **Nota para comparar bien con Etapa 0:** en esta compilación, `next analyze export` incluye el chunk base de runtime `static/chunks/3k1aq7pnyujrd.js` (`371.1 KiB` = React DOM + runtime de Next.js + Sentry cliente) en las 48 rutas App Router, y `static/chunks/2m0q_kuqz4s9u.css` (`115.3 KiB`) agrupado por Turbopack en 47 rutas. En `00-linea-base.md`, la columna por ruta dejaba fuera el runtime de `372.0 KB` (`1o-qvu_-ctfe5.js`). Por eso abajo se muestran tanto el **JS total** como el **JS síncrono**, el **JS asíncrono (`next/dynamic` / `import()`)** y el **JS sin el runtime de `371.1 KiB`**.

| Ruta | JS total (`analyze`, KiB) | JS síncrono (KiB) | JS asíncrono (KiB) | JS sin runtime `371.1 KiB` (KiB) | CSS total (KiB) | Etapa 0 (JS / CSS sin runtime) | Cambio principal vs Etapa 0 |
|---|---:|---:|---:|---:|---:|---|---|
| `/dashboard/tickets/[id]/ticket80mm` | **1,088.4** | 871.1 | 217.3 | **717.3** | 196.3 | 1,245.5 KB / 53.7 KB | **`jspdf` (`408.8 KB`) y `canvg` (`152.2 KB`) eliminados (`-528.2 KiB`)**; solo `html2canvas` (`193.7 KiB`) + `qrcode` (`23.6 KiB`) async |
| `/dashboard/users/create` | **1,036.0** | 1,036.0 | 0.0 | **664.9** | 188.5 | 1,050.5 KB / 56.4 KB | **`password-utils` (`101.3 KB`), `buffer` (`424.6 KB`) y `@prisma/client` (`57 KB`) eliminados (`-385.6 KiB` sin runtime)**; queda `password-policy.ts` + `zod` (`100.4 KiB`) |
| `/dashboard/profile/change-password` | **1,027.2** | 1,027.2 | 0.0 | **656.2** | 188.5 | 1,032.1 KB / 56.4 KB | **`password-utils` + `buffer` (`424.6 KB`) eliminados (`-375.9 KiB` sin runtime)**; queda `password-policy.ts` + `zod` (`100.4 KiB`) |
| `/dashboard` | **1,327.6** | 912.9 | 414.6 | **956.5** | 188.5 | 871.7 KB / 56.4 KB | **`recharts` (`414.6 KiB`) movido 100% a `next/dynamic` async**; JS síncrono sin runtime = `541.8 KiB` |
| `/dashboard/reports` | **1,278.3** | 871.9 | 406.4 | **907.2** | 191.5 | 818.2 KB / 50.2 KB | `recharts` (`406.4 KiB`) async vía `ReportsCharts.tsx` (`next/dynamic`) |
| `/dashboard/settings/service-templates/analytics` | **1,300.5** | 874.6 | 425.8 | **929.4** | 194.2 | 816.5 KB / 52.9 KB | **`recharts` (`425.8 KiB`) movido 100% a `next/dynamic` async**; JS síncrono sin runtime = `503.5 KiB` |
| `/dashboard/pos/history` | **940.8** | 940.8 | 0.0 | **569.7** | 188.5 | 524.7 KB / 56.4 KB | **`@prisma/client` (`57 KB`) eliminado del cliente** |
| `/dashboard/users` | **939.6** | 939.6 | 0.0 | **568.5** | 188.5 | 524.7 KB / 56.4 KB | **`@prisma/client` (`57 KB`) eliminado del cliente** |
| `/dashboard/users/[id]/edit` | **940.3** | 940.3 | 0.0 | **569.2** | 188.5 | 524.7 KB / 56.4 KB | **`@prisma/client` (`57 KB`) eliminado del cliente** |
| `/dashboard/invoices` | **938.1** | 938.1 | 0.0 | **567.0** | 188.5 | 467.7–491.3 KB / 56.4 KB | Base compartida + `DataTable` + `Sidebar` + `useUrlTableState` |
| `/dashboard/parts` | **934.6** | 934.6 | 0.0 | **563.5** | 188.5 | 467.7–491.3 KB / 56.4 KB | Base compartida + `DataTable` + `Sidebar` |
| `/dashboard/customers` | **931.4** | 931.4 | 0.0 | **560.3** | 188.5 | 467.7–491.3 KB / 56.4 KB | Base compartida + `DataTable` + `Sidebar` |
| `/dashboard/tickets` | **941.0** | 941.0 | 0.0 | **569.9** | 188.5 | 467.7–491.3 KB / 56.4 KB | Base compartida + `DataTable` + `Sidebar` |
| `/` | **802.3** | 802.3 | 0.0 | **431.2** | 168.7 | 412.7–427.6 KB / 38.1–50.2 KB | Base compartida + `@sentry` + CSS compartido `2m0q_kuqz4s9u.css` (`115.3 KiB`) |
| `/login` | **806.5** | 806.5 | 0.0 | **435.4** | 163.7 | 412.7–427.6 KB / 38.1–50.2 KB | Base compartida + `@sentry` + CSS compartido `2m0q_kuqz4s9u.css` (`115.3 KiB`) |
| `/tickets/status` | **815.5** | 815.5 | 0.0 | **444.4** | 165.3 | 412.7–427.6 KB / 38.1–50.2 KB | Base compartida + `@sentry` + CSS compartido `2m0q_kuqz4s9u.css` (`115.3 KiB`) |

---

## 5. Lighthouse (`13.7.0`), Playwright E2E y Endpoints PWA (en servidor de producción)

Todas las mediciones se ejecutaron contra `npx next start -p 3005 -H 127.0.0.1` (`AUTH_URL=http://127.0.0.1:3005`, `NEXTAUTH_URL=http://127.0.0.1:3005`, `EMAIL_PROVIDER=log`) sobre el commit `5d0f2f1`.

### 5.1 Lighthouse `13.7.0` (Móvil y Escritorio)

Las rutas públicas se midieron en un perfil limpio sin `--disable-storage-reset`. Las rutas privadas (`/dashboard`, `/dashboard/tickets`) se midieron autenticadas como `t1-admin` (`admin@electrofix.com`) verificando que `finalDisplayedUrl` coincidiera exactamente con la ruta pedida (sin redirección a `/login`).

| Ruta | Modo | Perf | A11y | Best Pract. | SEO | FCP | LCP | TBT | CLS | Notas y comparación vs Etapa 0 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `/` | Móvil | **100** | **100** *(antes 96)* | **96** | **100** | 1.1 s | 1.1 s | 30 ms | **0** | `failedA11y: []`; `96` en Best Practices por 404 local de `/_vercel/*` |
| `/` | Escritorio | **100** | **100** *(antes 96)* | **96** | **100** | 0.3 s | 0.3 s | 0 ms | **0** | `failedA11y: []`; 404 local `/_vercel/*` |
| `/login` | Móvil | **89** *(antes 91)* | **100** | **96** | **66** | 0.9 s | 3.6 s | 100 ms | **0** | `SEO = 66` por `noindex` intencional (`is-crawlable`); 404 `/_vercel/*` |
| `/login` | Escritorio | **100** | **100** | **96** | **66** | 0.2 s | 0.8 s | 0 ms | **0** | `SEO = 66` por `noindex` intencional; 404 `/_vercel/*` |
| `/tickets/status` | Móvil | **100** | **100** *(antes 96)* | **96** | **100** | 1.1 s | 1.1 s | 50 ms | **0** | `failedA11y: []`; 404 `/_vercel/*` |
| `/tickets/status` | Escritorio | **100** | **100** *(antes 96)* | **96** | **100** | 0.3 s | 0.3 s | 0 ms | **0** | `failedA11y: []`; 404 `/_vercel/*` |
| `/dashboard` | Móvil (auth) | **84** *(antes 100)* | **100** *(antes 94)* | **96** | **100** | 0.9 s | 4.3 s | 90 ms | **0** | `failedA11y: []`, **CLS `0`**; LCP refleja los bloques reales en streaming + gráficas `next/dynamic` |
| `/dashboard` | Escritorio (auth) | **98** *(antes 100)* | **100** *(antes 94)* | **96** | **100** | 0.3 s | 1.0 s | 0 ms | **0** | `failedA11y: []`, **CLS `0`** |
| `/dashboard/tickets` | Móvil (auth) | **86** *(antes 98)* | **100** | **96** | **66** | 0.9 s | 4.2 s | 90 ms | **0** | `SEO = 66` por `noindex` del dashboard (`is-crawlable`); 404 `/_vercel/*` |
| `/dashboard/tickets` | Escritorio (auth) | **99** *(antes sin auth)* | **100** | **96** | **66** | 0.3 s | 1.0 s | 0 ms | **0** | Medido autenticado; `SEO = 66` por `noindex`; 404 `/_vercel/*` |

**Resumen:** **10/10** corridas logran **`Accessibility = 100`** (`failedA11y: []`) y **`CLS = 0`**. Las puntuaciones de `SEO = 66` en `/login` y `/dashboard/tickets` se deben a las etiquetas `noindex` intencionales para que los buscadores no indexen el acceso ni pantallas privadas, y el `96` en `Best Practices` se debe a los 404 locales de `/_vercel/insights/*` y `/_vercel/speed-insights/*` (que solo existen al desplegar en Vercel).

### 5.2 Playwright E2E + `@axe-core/playwright`

Se ejecutaron `tests/e2e/a11y.spec.ts` y las suites de lectura/RBAC no destructivas (dejando fuera las 5 suites que escriben o borran datos reales en Neon/Vercel Blob: `tickets.spec.ts`, `tickets-full-lifecycle.spec.ts`, `service-templates-wizard.spec.ts`, `pos-cash-register.spec.ts` y `documents-exports-audit.spec.ts`), usando configuraciones externas en el directorio temporal para no tocar `playwright.config.ts`:

- **Batch 1 (`auth.setup.ts` + 7 specs no destructivas):** código de salida **`0`** — **`21 passed | 3 skipped (fixme) | 0 failed`** en `35.6s`.
- **Batch 2 (`tests/e2e/login.spec.ts`, sin `setup`):** código de salida **`0`** — **`3 passed | 1 skipped (fixme) | 0 failed`** en `9.8s`.
- **Total combinado:** **`24 passed | 4 skipped (fixme preexistentes) | 0 failed`**:
  - `auth.setup.ts` (6 roles): `1/1 passed` (`14.3s`)
  - `a11y.spec.ts` (`@axe-core/playwright` en `/`, `/login`, `/tickets/status`, `/dashboard`, `/dashboard/tickets`, `/dashboard/invoices`, `/dashboard/customers`, `/dashboard/parts`): **`8/8 passed`** (`0` violaciones críticas o serias)
  - `miller-heuristic.spec.ts`: `4/4 passed`
  - `multi-tenant-rbac.spec.ts`: `3 passed | 2 skipped` (`fixme` `BUG-06`, `BUG-09`)
  - `reports-rbac.spec.ts`: `2/2 passed`
  - `public-ticket-status.spec.ts`: `1 passed | 1 skipped` (`fixme` `BUG-05`)
  - `notifications.spec.ts`: `1/1 passed`
  - `service-templates.spec.ts`: `1/1 passed`
  - `login.spec.ts`: `3 passed | 1 skipped` (`fixme` `BUG-03`)

- **Revalidación `@axe-core/playwright` en servidor de producción (`f7ead30`):** se verificó nuevamente en Chromium headless contra `http://127.0.0.1:3005` el contraste corregido en `/` modo oscuro (`cookie theme=dark`, SSR `<html data-theme="dark">`):
  - `/`, `/login`, `/tickets/status`, `/design-system` (claro/defecto) y `/` (`data-theme="dark"`): **`0` violaciones totales y `0` violaciones críticas/serias** en los 5 casos.
  - Nota: en esa corrida puntual `POST /login` permaneció en `/login` (sin acceso a sesión de dashboard en esa instancia), por lo que el comportamiento de foco y cierre con `Tab` en `ThemeSwitcher` quedó cubierto y verificado en `src/components/ui/ThemeSwitcher.test.tsx`.

### 5.3 Endpoints PWA verificados en producción

| Endpoint | Código HTTP | `Content-Type` | Tamaño | Comparación con Etapa 0 |
|---|---:|---|---:|---|
| `GET /serwist/sw.js` | **200** | `application/javascript` | **`48,085` bytes** | `119,725` bytes en Etapa 0 (`-71,640` bytes / `-59.8%`) |
| `GET /manifest.json` | **200** | `application/json; charset=UTF-8` | **`804` bytes** | Activo |
| `GET /~offline` | **200** | `text/html; charset=utf-8` | **`18,670` bytes** | Activo |
| `GET /api/health` | **200** | `application/json` | **`102` bytes** | Activo |

---

## 6. Pruebas manuales en navegador real (R3)

Verificado con Chromium real (`launchPersistentContext` autenticado contra `http://127.0.0.1:3005`):

1. **Temas (`light`, `dark`, `dark-colorblind`) y cookie SSR `data-theme`:**
   - Al cambiar el tema con `ThemeSwitcher`, el `<html>` actualiza al instante `data-theme` y `style.colorScheme`, y guarda la cookie `theme`.
   - Al pedir `/dashboard` directamente al servidor (`fetch` de HTML inicial sin esperar JavaScript), el servidor respondió `200` ya con el atributo y estilo correctos para los tres casos:
     - `dark` → `<html lang="es" class="_6xTrPq_variable" data-theme="dark" style="color-scheme:dark">` (**PASS**)
     - `dark-colorblind` → `<html lang="es" class="_6xTrPq_variable" data-theme="dark-colorblind" style="color-scheme:dark">` (**PASS**)
     - `light` → `<html lang="es" class="_6xTrPq_variable" data-theme="light" style="color-scheme:light">` (**PASS**)

2. **Navegación completa por teclado:**
   - **`ThemeSwitcher`:** Desde el botón (`aria-label="Cambiar tema: Light"`, `aria-haspopup="menu"`), `Enter` abre el menú (`aria-expanded="true"`), `ArrowDown`, `ArrowUp`, `Home` y `End` recorren las opciones, **`Escape` cierra el menú y devuelve el foco al botón disparador** (`focusReturnedToTrigger: true`), y `Enter` confirma la selección (`dark`) actualizando `data-theme="dark"`. (**PASS**)
   - **`Modal` (`<dialog>`):** Probado en `/dashboard/pos/quotations` con el botón `+ Nueva Cotización`. Se abre un `<dialog open aria-modal="true">` nativo, el foco entra dentro del diálogo (`activeInsideDialog: true`), `Tab` (×8) y `Shift+Tab` quedan atrapados dentro sin escapar al fondo (`allTabsInsideDialog: true`, `shiftTabInside: true`), y `Escape` cierra el modal y **devuelve el foco al botón que lo abrió** (`focusReturned: true`). (**PASS**)
   - **`DataTable` ordenable con teclado:** En `/dashboard/invoices`, al navegar con teclado hasta el botón dentro de `<th scope="col" aria-sort="none">` ("No. Factura") y pulsar `Enter`, `aria-sort` cambió a **`descending`** (`?sort=invoiceNumber&order=desc`), y con una segunda pulsación cambió a **`ascending`** (`?sort=invoiceNumber&order=asc`) sin recargar toda la página (`noFullReload: true`). (**PASS**)

3. **Service Worker y modo sin conexión (`src/app/sw.ts` y `src/components/PWAProvider.tsx`):**
   - Registro activo en `/`: `controllerScript = "http://127.0.0.1:3005/serwist/sw.js"`, `activeState = "activated"`, `hasController = true`.
   - Después de navegar autenticado a `/dashboard` y consultar `GET /api/health` (`200`) y `GET /api/notifications` (`404`), la inspección de `Cache Storage` mostró:
     - `offline-fallback-v1` (`1` entrada: `["/~offline"]`)
     - `serwist-precache-v2-http://127.0.0.1:3005/` (`117` entradas)
     - `pages-rsc-prefetch` (`6` entradas), `static-font-assets` (`1`), `others` (`1`)
     - **Fugas de rutas privadas o sensibles (`/api/*`, `/dashboard*`, `/tickets/status/*`, `/login`):** **`0` entradas (`[]`)** — (**PASS**).
   - Al activar `offline: true` y navegar a `/reset-password` (ruta pública no visitada ni cacheada previamente, `resetCachedBefore: false`), `setCatchHandler` mostró la página `/~offline` (*"Sin conexión — No tienes acceso a internet en este momento..."*). (**PASS**)
   - Además, `PWAProvider.tsx` ya evita recargar automáticamente durante la primera activación del Service Worker (cuando `navigator.serviceWorker.controller` empieza en `null`), recargando solo cuando un Service Worker nuevo reemplaza a uno anterior activo.

---

## 7. Lo que quedó pendiente y por qué

1. **`cacheComponents: true` + `"use cache"` / `cacheLife` en páginas:**
   - *Qué se hizo:* Se activó `reactCompiler: true` en `next.config.base.ts` (línea 30), se creó `src/lib/cached-tenant-data.ts` usando `cache()` + `unstable_cache` (`revalidate: 300`, con etiquetas `tenant-settings` / `tenant-settings:${tenantId}` invalidadas con `revalidateTag(..., 'max')` en `src/lib/tenant-settings-actions.ts:72`), y se añadieron 4 bloques `<Suspense>` con `DashboardSkeleton` en `src/app/dashboard/page.tsx` más `8` archivos `loading.tsx`.
   - *Por qué quedó pendiente:* En Next.js 16, `cacheComponents: true` es incompatible con `export const dynamic = 'force-dynamic'`, y actualmente hay **8 rutas** que lo usan (`src/app/api/cron/quotations/route.ts`, `src/app/api/cron/sla-check/route.ts`, `src/app/api/health/route.ts`, `src/app/api/ready/route.ts`, `src/app/health/route.ts`, `src/app/ready/route.ts`, `src/app/dashboard/pos/quotations/page.tsx`, `src/app/dashboard/pos/returns/page.tsx`).

2. **Paginación en servidor (SQL) para 5 tablas cliente pequeñas:**
   - *Qué se hizo:* `useUrlTableState` (`src/hooks/useUrlTableState.ts`) guarda `search` (con debounce vía `useDebouncedUrlSearch`), `status`, `sort`, `order` y `page` (`useUrlPagination` en `963d7e3`) en `searchParams` vía `router.replace(..., { scroll: false })`, conectando `<PaginationControls />` en `InvoicesClient`, `SalesHistoryClient` y `UsersClient` además de filtros/orden URL en `QuotationsClient`, `ReturnsClient` y `DataTable`.
   - *Por qué quedó pendiente la consulta SQL:* Esas tablas manejan listados acotados por taller y filtran/ordenan en memoria sin lanzar consultas SQL en cada tecla; las tablas grandes (`tickets`, `customers`, `parts` y `notifications`) ya usaban paginación del lado del servidor.

3. **Rutas públicas pasaron de `○ (Static)` a `ƒ (Dynamic)` al eliminar el parpadeo de tema:**
   - *Por qué ocurrió:* `src/app/layout.tsx:103-120` lee `await cookies()` en cada petición para entregar `data-theme` y `colorScheme` en el primer HTML del servidor. Eso evita que el usuario vea un destello blanco antes de cargar el modo oscuro, pero convierte las rutas bajo `RootLayout` (`/`, `/login`, `/forgot-password`, `/reset-password`, `/design-system`, `/~offline`, `/_not-found`) en dinámicas (`ƒ`) durante `next build`.

4. **Modo sin conexión sin cola de escritura ni guardado en IndexedDB:**
   - *Por qué quedó pendiente:* `src/app/sw.ts` protege la privacidad forzando `NetworkOnly()` en `/api/*`, `/dashboard*`, `/tickets/status/*` y `/login`, y muestra `/~offline` cuando falta conexión en páginas públicas. Capturar formularios sin red requeriría una cola persistente en IndexedDB y resolución de conflictos con el inventario/caja multi-tenant, algo fuera del alcance de esta auditoría.

5. **Otros puntos de menor prioridad dejados tal cual:**
   - **`Select` nativo (`src/components/ui/Select.tsx`):** se mantuvo `<select>` nativo accesible en lugar de añadir una dependencia extra (`Base UI`, `Radix UI` o `React Aria`).
   - **Validación completa de esquemas en cliente:** se separó `src/lib/password-policy.ts` para sacar `crypto` del navegador y se incorporó `<SubmitButton />` (`useFormStatus()`) + `aria-busy` en `<Button isLoading />` (`1c436e4`), pero la validación completa de formularios sigue ejecutándose en servidor con Zod + `useActionState` (sin duplicar todos los esquemas Zod en cada formulario cliente).
   - **CSP estática (`next.config.base.ts:9-25`):** sigue usando política estática (`'unsafe-inline'`) sin nonces generados por petición en `proxy.ts`.
   - **Hojas CSS locales bajo `src/app/**/*.css`:** `npm run lint:css` ya cubre todo `src/components/**/*.css` y `src/app/globals.css` (`f7ead30`, con `0` errores); solo quedan fuera de `stylelint` las hojas CSS específicas de páginas bajo `src/app/**/*.css`.
   - **`html2canvas` para descarga PNG / Share:** aunque `jspdf` y `canvg` se eliminaron (el PDF de 80mm ya se genera en servidor con `@react-pdf/renderer`), `html2canvas` (`193.7 KiB`) se conserva con `import()` dinámico en `TicketActions.tsx:82` (aislado con `.exportSafe`) para descargar o compartir la imagen PNG del ticket térmico.
   - **Storybook:** no se instaló.

---

## 8. Qué cambió en cómo se ve la app

- **Textos y botones más fáciles de leer:** se corrigieron los contrastes que fallaban en pruebas reales: botones `.searchBtn` y `.bannerBtn` en `/`, el buscador `.searchInput` y botones `.primaryHeroBtn`/`.secondaryHeroBtn` en `/` modo oscuro (`8e9aafa`), enlace inferior `.footerBottom` en el pie oscuro de `/`, botón `.searchButton` en `/tickets/status` y en los filtros de `/dashboard/tickets` (especialmente en modo oscuro), badge `.statusInProgress` de tickets usando `var(--color-accent-700)` (`f7ead30`), correos de técnicos en `TechnicianMetrics`, botones `.btn-glass` y `.btn-primary`/`.btn-success`/`.btn-danger`, además de quitar la animación inicial con `opacity: 0` en `/dashboard/invoices` para que el contenido se vea nítido de inmediato.
- **Botones más cómodos al tacto:** los botones pequeños y normales de `Button`, el botón de cierre de `Modal`, el botón de cerrar sesión en `Sidebar` y los controles de búsqueda de `/tickets/status` y filtros de tickets ahora respetan un área táctil mínima de `44×44 px`.
- **Ventanas emergentes y tablas más claras y navegables:** `Modal` ahora usa `<dialog>` nativo con fondo difuminado (`::backdrop`) —incluyendo el modal unificado para registrar pagos de facturas—, y `DataTable` tiene botones ordenables visibles en los encabezados sin apilar efectos de desenfoque (`backdrop-filter`) sobre las filas al pasar el cursor.
- **Modo oscuro y daltónico consistentes desde el primer instante:** `dark-colorblind` quedó unificado con `dark` en `Card`, `Modal`, `Badge`, `Toast` y `globals.css`, usando `light-dark()`, respaldos `@supports not (backdrop-filter: ...)` para navegadores sin desenfoque, soporte para `prefers-reduced-transparency: reduce` y carga inicial sin parpadeo blanco al abrir la página.
- **Iconografía uniforme, jerarquía y retroalimentación visual:** se reemplazaron emojis por iconos de `lucide-react` (`ThemeSwitcher`, `ExportButton`, `TicketActions`, botón de salir), se corrigió el orden de títulos (`h2` en `StatCard`, `h3` en `UrgentTicketsWidget`), las gráficas incluyen resúmenes y tablas accesibles para lectores de pantalla, el dashboard muestra esqueletos (`DashboardSkeleton`) que coinciden con la altura real de las tarjetas y gráficas (`CLS = 0`), cada sección del dashboard tiene pantallas limpias de error y "no encontrado" (`SectionFeedback`), y cuando hay una actualización del Service Worker aparece un banner discreto abajo a la derecha para recargar cuando el usuario decida.
