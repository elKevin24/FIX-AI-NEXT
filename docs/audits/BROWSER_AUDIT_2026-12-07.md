# Auditoría de navegador — 7 capas (issue #125)

Registro de verificación de la auditoría de navegador solicitada para producción.
Fecha original: 2026-12-07. Última actualización: 2026-12-12.

- **Entorno:** Next.js 16.5 (build standalone), `http://localhost:3000`, `/health` y `/ready` con `database: "connected"`.
- **Método:** revisión de código fuente + pruebas E2E/manuales previas.
- **Fuente de verdad del estado:** issues abiertos en GitHub y el último run de CI.

## Resultado por capa

| Capa | Verificación realizada | Resultado 2026-12-07 | Estado 2026-12-12 | Issues relacionados |
|------|------------------------|---------------------|-------------------|---------------------|
| 1. Estados y resiliencia | Doble clic en submit, validación de formularios, expiración de sesión | PASS parcial | ✅ Doble submit cubierto (`Button` con `isLoading`/`disabled`, `useActionState`). Concurrencia de servidor resuelta en #115 (secuencias atómicas + `$transaction`). #104 cerrado. | #115, #104 |
| 2. Navegación e historial | Back/Forward, F5, deep links, 404 en rutas dinámicas | FAIL en rutas dinámicas | ✅ Cerrados #71 (detalle de cliente), #102 (enlaces Editar 404 + HTML inválido), #103 (foco en Modal), #81 (protección de rutas auditada). El E2E de navegación corre en CI. | #71, #102, #103, #81 |
| 3. Integraciones CSP/CORS | Cabeceras CSP, mixed content, terceros | PASS con hardening pendiente | 🟡 CSP aplicada; `connect-src` ya está en allowlist explícita (Vercel scripts + Sentry). `script-src 'unsafe-inline'` pendiente de nonce en #122. | #122 |
| 4. Descargas y subidas | Exportaciones, PDFs, adjuntos, validación de tipo/tamaño | PASS con brecha de UI | ✅ Export CSV en Reportes y export XLSX/CSV en `/api/export/[type]` (#83). Adjuntos endurecidos (#99, #108): proxy autenticado, ownership en DELETE, rate limit, text/plain validado. | #83, #111, #99 |
| 5. Accesibilidad crítica | Teclado, foco en modales, labels | FAIL documentado | 🟡 #103 cerrado (foco en Modal). Pendiente #112 (WCAG AA). | #103, #112 |
| 6. Telemetría y analítica | GA4/GTM/píxeles, eventos de conversión | PASS parcial | 🟡 Pageviews + Sentry; eventos de producto pendientes en #124. | #124 |
| 7. SEO e indexación | `robots.txt`, `noindex`, canonical, títulos | FAIL parcial | ✅ #123 resuelto: sin canonical global, `/tickets/status/[id]` con `noindex` y metadata genérica. | #123 |

## Falsos positivos descartados (con evidencia)

1. **"Analytics y SpeedInsights son componentes nulos"** — FALSO. Se montan en `src/app/layout.tsx` (solo en Vercel desde el fix de CI E2E).
2. **"Formularios sin protección contra doble clic"** — FALSO. `Button` aplica `disabled={disabled || isLoading}`; los formularios usan `isPending` de `useActionState`. La duplicidad real por concurrencia era de servidor (#115).
3. **"La CSP bloquea las imágenes de adjuntos en Vercel Blob"** — FALSO. Los adjuntos se sirven por proxy same-origin (`/api/tickets/[id]/attachments/[attachmentId]`) y `img-src 'self'` los permite; el proxy valida host `*.public.blob.vercel-storage.com`.
4. **"Las rutas de exportación no tienen autenticación"** — FALSO. `/api/export/*` valida `auth()`, `canExportData` y usa `getTenantPrisma`.
5. **"Adjuntos sin validación de contenido ni ownership"** — PARCIALMENTE FALSO. Magic bytes, bloqueo de `..`, técnico asignado y ownership en DELETE existen; el residual `access: 'public'` de Blob queda documentado en #99 (limitación de `@vercel/blob@0.27.x`).

## Pendiente

- [ ] #112 (accesibilidad WCAG AA) y #122 (nonce de CSP) cuando se aborden.
- [ ] #124 (eventos de producto).
- [ ] Confirmar en producción que `NEXT_PUBLIC_APP_URL` apunta al dominio correcto y que no hay `noindex` heredado de staging.
