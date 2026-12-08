# Etapa 0 — Línea Base de Mediciones Frontend (`FIX-AI-NEXT`)

- **Fecha:** 2026-12-05
- **Rama:** `audit/mejoras-frontend` (creada desde `master` en commit `5e2bd44`; los cambios sin confirmar previos en `master` se guardaron intactos en `git stash` con etiqueta `wip-antes-de-auditoria-frontend`).
- **Stack medido:** Next.js `16.5.0` (Turbopack), React `19.3.0`, TypeScript `5.x`, `@serwist/turbopack` `9.5.12`.

---

## 1. Errores estáticos y pruebas

| Herramienta | Resultado | Detalle |
|---|---|---|
| `npx tsc --noEmit` | **1 error** | `src/use-cases/index.ts(40,15): error TS2459: Module '"./tickets/CreateBatchTicketsUseCase"' declares 'TenantDb' locally, but it is not exported.` (`src/use-cases/tickets/CreateBatchTicketsUseCase.ts:16`). |
| `npm run lint` (`eslint .`) | **0 errores, 1 advertencia** | Advertencia: `tests/e2e/auth.setup.ts:18:3` (`security/detect-non-literal-fs-filename`). |
| `stylelint` | **No instalado** | No existe en `package.json` ni globalmente. |
| `npm test` (`vitest run`) | **75 pasadas / 3 omitidas (78 suites)** | **629 pruebas pasadas, 5 omitidas (634 total)** en `15.45s`. |

---

## 2. Conteo de archivos `'use client'`

- **Total de archivos con `'use client'` / `"use client"` en `src/`:** **100 archivos** (de `.ts` / `.tsx`).
- **Desglose aproximado:**
  - Páginas App Router completas con `'use client'`: **4** (`src/app/login/page.tsx`, `src/app/forgot-password/page.tsx`, `src/app/reset-password/page.tsx`, `src/app/dashboard/parts/create/page.tsx`, `src/app/~offline/page.tsx` — **5 archivos `page.tsx`**).
  - Error boundaries: **3** (`src/app/error.tsx`, `src/app/global-error.tsx`, `src/app/dashboard/error.tsx`).
  - Componentes de dominio/vistas en `src/app/dashboard/**` y `src/app/tickets/**`: **48 archivos** (`*Client.tsx`, `*Form.tsx`, `*Modal.tsx`, `*Filters.tsx`, `*Section.tsx`, etc.).
  - Componentes en `src/components/**` y contextos en `src/context*/**`: **44 archivos** (incluyendo 10 en `src/components/ui/`).

---

## 3. Resultado de `next build` y rutas

> **Nota de medición:** `npm run build` (`next build`) falla en el paso `Running TypeScript ...` por el error preexistente `TS2459` en `src/use-cases/index.ts:40`. La compilación de Turbopack sí completó antes del chequeo de tipos, y para obtener el mapa completo de rutas y levantar el servidor de producción sin editar código se ejecutó `npx next build --experimental-build-mode compile` + `npx next build --experimental-build-mode generate`.

- **Total de rutas compiladas:** **79 rutas** (50 páginas prerenderizadas o dinámicas + API routes + `/serwist/[path]`).
- **Tipo de renderizado:**
  - **Estáticas (`○`):** `/`, `/_not-found`, `/~offline`, `/design-system`, `/forgot-password`, `/login`, `/reset-password`, `/robots.txt`, `/sitemap.xml` (**9 rutas**).
  - **SSG (`●`):** `/serwist/sw.js`, `/serwist/sw.js.map` (**2 rutas**).
  - **Dinámicas (`ƒ`, server-rendered on demand):** todas las rutas de `/dashboard/**`, `/tickets/status/**`, `/health`, `/ready` y `/api/**` (**68 rutas**).
- **Proxy / Middleware:** `src/proxy.ts` detectado correctamente como `ƒ Proxy (Middleware)`.
- **Serwist Service Worker:** compilado con `esbuild`, **111 entradas en precaché (`4827.03 KiB`)**.

### JS inicial compartido (`build-manifest.json` en disco, sin comprimir)

Todas las rutas App Router cargan estos chunks iniciales comunes (`polyfillFiles` + `rootMainFiles`):

| Chunk | Tamaño en disco (sin comprimir) | Contenido principal |
|---|---:|---|
| `static/chunks/1o-qvu_-ctfe5.js` | **372.0 KB** | Runtime de cliente React / Next.js compartido |
| `static/chunks/2yj9o9_1m_3bt.js` | **131.0 KB** | Router / módulos base de `next` |
| `static/chunks/0cz1d0mv5g_q7.js` | **110.0 KB** | `polyfillFiles` (polyfills de Next.js) |
| `static/chunks/2w6zwe9y7zq99.js` | **47.0 KB** | `@swc/helpers`, helpers de `next` |
| `static/chunks/430fe5p0q29te.js` | **46.2 KB** | `@sentry/core`, `@sentry/conventions` |
| `static/chunks/3p6w1rw4elimv.js` | **18.7 KB** | Bootstrap cliente |
| `static/chunks/turbopack-3y59_mw2e1prm.js` | **11.8 KB** | Runtime de Turbopack |
| **Total JS inicial compartido** | **736.7 KB** | *(~200-230 KB estimado en transferencia gzip/brotli; Next.js 16 ya no imprime `First Load JS` en consola)* |

---

## 4. Analizador de bundle (`npx next analyze -o` + `npx next analyze export`)

Totales en `.next/static/chunks`: **100 archivos** (**3,781.9 KB JS** + **290.9 KB CSS** sin comprimir).

### Top 15 chunks cliente más pesados (sin comprimir, snapshot `analyze`)

| Tamaño | Chunk | Módulos principales incluidos |
|---:|---|---|
| **424.6 KB** | `static/chunks/2phv-d0vddp5-.js` | `buffer`, `base64-js`, `ieee754`, `string_decoder`, `events`, `safe-buffer` *(polyfills Node en cliente)* |
| **408.8 KB** | `static/chunks/3x5s7fhvtxjh-.js` | `jspdf` *(async en `/dashboard/tickets/[id]/ticket80mm`)* |
| **364.5 KB** | `static/chunks/0rs36fgeqiuyd.js` | `recharts`, `d3-shape`, `@reduxjs/toolkit`, `immer`, `es-toolkit`, `decimal.js-light` |
| **193.7 KB** | `static/chunks/1hlxg4anqqi7l.js` | `html2canvas` *(async en `/dashboard/tickets/[id]/ticket80mm`)* |
| **152.2 KB** | `static/chunks/20acyz_8w3na_.js` | `canvg`, `core-js`, `raf`, `rgbcolor` *(dependencia transitiva de `jspdf`)* |
| **131.0 KB** | `static/chunks/2yj9o9_1m_3bt.js` | `next` *(base compartida)* |
| **110.0 KB** | `static/chunks/0cz1d0mv5g_q7.js` | Polyfills base de Next.js |
| **101.3 KB** | `static/chunks/28jdg-kdza-q4.js` | `src/lib/password-utils.ts` *(arrastrado a cliente por `crypto`)* |
| **57.0 KB** | `static/chunks/0yxshipg7z4wx.js` | `@prisma/client` (`index-browser.js`) + `@prisma/client-runtime-utils` |
| **52.5 KB** | `static/chunks/3fqirj03xqf_l.js` | `src/components/ui/DataTable.tsx` + `DataTable.module.css` |
| **47.0 KB** | `static/chunks/2w6zwe9y7zq99.js` | `@swc/helpers`, `next` |
| **46.2 KB** | `static/chunks/430fe5p0q29te.js` | `@sentry/core`, `@sentry/conventions` |
| **39.6 KB** | `static/chunks/402helw8z2hdr.js` | `recharts` + `next` |
| **38.6 KB** | `static/chunks/3r279ley_8eh2.js` | `lucide-react`, `GlobalSearch`, `Button`, `Badge`, `Alert` |
| **38.1 KB** | `static/chunks/2qq88b-5rokay.css` | `src/app/globals.css` |

### Peso total de JS/CSS cliente asociado por ruta (top rutas según `next analyze export`, sin comprimir)

> Nota: Incluye chunks síncronos y asíncronos (`import()` dinámico) referenciados por la ruta.

| Ruta | JS cliente (KB) | CSS (KB) | Hallazgo principal |
|---|---:|---:|---|
| `/dashboard/tickets/[id]/ticket80mm` | **1,245.5 KB** | 53.7 KB | `jspdf` + `html2canvas` + `canvg` + `dompurify` + `qrcode` + polyfill `buffer` (dinámicos al hacer clic) |
| `/dashboard/users/create` | **1,050.5 KB** | 56.4 KB | **Fuga al cliente:** `password-utils.ts` + polyfills Node (`buffer`, 424.6 KB) + `@prisma/client` (57 KB) |
| `/dashboard/profile/change-password` | **1,032.1 KB** | 56.4 KB | **Fuga al cliente:** `password-utils.ts` + polyfills Node (`buffer`, 424.6 KB) |
| `/dashboard` | **871.7 KB** | 56.4 KB | **`recharts` estático** (~440.9 KB entre 3 chunks) sin `next/dynamic` |
| `/dashboard/reports` | **818.2 KB** | 50.2 KB | `recharts` en chunk asíncrono vía `next/dynamic` |
| `/dashboard/settings/service-templates/analytics` | **816.5 KB** | 52.9 KB | **`recharts` estático** sin `next/dynamic` |
| `/dashboard/pos/history`, `/dashboard/users`, `/dashboard/users/[id]/edit` | **524.7 KB** | 56.4 KB | Incluyen `@prisma/client` en navegador (57 KB) por importar enums sin `import type` |
| `/dashboard/invoices`, `/dashboard/parts`, `/dashboard/customers`, `/dashboard/tickets` | **467.7–491.3 KB** | 56.4 KB | Base compartida + `DataTable` + `Sidebar` |
| `/`, `/login`, `/tickets/status` | **412.7–427.6 KB** | 38.1–50.2 KB | Base compartida + `@sentry` |

---

## 5. Lighthouse (Móvil y Escritorio, build de producción)

Medido con Lighthouse `13.7.0` contra `next start` (`http://localhost:3000` / `http://127.0.0.1:3000`). Para rutas privadas se usó un perfil persistente de Chromium autenticado con la sesión `t1-admin`.

| Ruta | Modo | Perf | A11y | Best Pract. | SEO | FCP | LCP | TBT | CLS | Notas |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `/` | Móvil | **100** | **96** | **96** | **100** | 1.0 s | 1.0 s | 30 ms | 0 | Falla `color-contrast` (2.04:1 y 3.3:1) y 404 de `/_vercel/*` en consola |
| `/` | Escritorio | **100** | **96** | **96** | **100** | 0.3 s | 0.3 s | 0 ms | 0 | Mismos hallazgos |
| `/login` | Móvil | **91** | **100** | **96** | **66** | 0.9 s | 3.5 s | 70 ms | 0 | `noindex` intencional (`seo:is-crawlable`), 404 `/_vercel/*` en consola |
| `/login` | Escritorio | **100** | **100** | **96** | **66** | 0.3 s | 0.8 s | 0 ms | 0 | `noindex` intencional |
| `/tickets/status` | Móvil | **100** | **96** | **96** | **100** | 1.1 s | 1.1 s | 50 ms | 0 | Falla `color-contrast` (3.24:1 en botón Buscar) y 404 `/_vercel/*` |
| `/tickets/status` | Escritorio | **100** | **96** | **96** | **100** | 0.3 s | 0.3 s | 0 ms | 0 | Mismos hallazgos |
| `/dashboard` | Móvil (auth) | **100** | **94** | **96** | **100** | 1.1 s | 1.1 s | 0 ms | 0 | Falla `color-contrast` (2.45:1) y `heading-order` (`h1→h3`, `h2→h4`) |
| `/dashboard` | Escritorio (auth) | **100** | **94** | **96** | **100** | 0.3 s | 0.3 s | 0 ms | 0 | Mismos hallazgos |
| `/dashboard/tickets` | Móvil (auth) | **98** | **100** | **96** | **66** | 1.1 s | 1.8 s | 20 ms | 0 | Nota: `seo` bajó por regla `is-crawlable`; `errors-in-console` por `/_vercel/*` |
| `/dashboard/tickets` | Escritorio | *No medido autenticado* | — | — | — | — | — | — | — | La sesión no persistió entre corridas y redirigió a `/login` (sobre `/login` dio Perf 99, A11y 100) |

### Verificación PWA en producción (Lighthouse 13 ya no incluye categoría PWA)
- `GET /serwist/sw.js`: HTTP `200`, `application/javascript`, `119,725` bytes.
- `GET /manifest.json`: HTTP `200`, `application/json`, `name: "FIX Workshop"`, iconos `192x192` y `512x512` PNG + SVG.
- `GET /~offline`: HTTP `200`, página offline dedicada disponible.
- **Riesgo detectado:** el Service Worker usa `defaultCache` de `@serwist/turbopack/worker` sin exclusiones para rutas `/dashboard/**` ni `/api/**` privadas (ver detalle en `01-informe.md`).
