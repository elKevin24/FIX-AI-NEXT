# Registro de Issues Técnicos — FIX Workshop (FIX-AI-NEXT)

Este directorio centraliza los issues técnicos generados a partir de auditorías de Frontend, UI/UX, Accesibilidad (WCAG 2.1 AA) y QA, en formato listo para seguimiento en proyecto o importación directa a GitHub Issues.

> **Nota:** En este entorno no hay una integración CLI/API de GitHub autenticada, por lo que cada issue se documenta y versiona directamente en el repositorio con trazabilidad de estado, criterios de aceptación y archivos modificados.

---

## Auditoría Frontend, UI/UX & WCAG 2.1 AA — 2026-12-04

**Detalle completo de fichas:** [`AUDIT_2026-12-04_ISSUES.md`](./AUDIT_2026-12-04_ISSUES.md)

### Resumen
- **Estado:** 🟢 15 / 15 Resueltos
- **Desglose:** 🔴 Críticos: 3 | 🟠 Altos: 5 | 🟡 Medios: 5 | 🔵 Bajos: 2

| ID | Prioridad | Tipo | Título | Etiquetas | Estado |
|----|-----------|------|--------|-----------|--------|
| `AUD-001` | 🔴 Crítico | Bug | `[UI/Frontend]` Clases CSS inexistentes rompen layout e iconos SVG en `/forgot-password` y `/reset-password` | `frontend`, `ui`, `css`, `auth`, `critical` | ✅ Resuelto |
| `AUD-002` | 🔴 Crítico | Accesibilidad | `[a11y]` Contraste 1:1 en Dark Mode en Landing y estilos inline claros en `audit-logs` y `availability` | `a11y`, `wcag-aa`, `dark-mode`, `contrast` | ✅ Resuelto |
| `AUD-003` | 🔴 Crítico | Accesibilidad | `[a11y]` Ordenamiento/filas de `DataTable` inaccesibles por teclado y modales custom sin ARIA en `SalesHistoryClient` | `a11y`, `wcag-aa`, `keyboard`, `modal` | ✅ Resuelto |
| `AUD-004` | 🟠 Alto | Accesibilidad | `[a11y]` Landmarks `<main>` anidados y skip-link sin omitir navegación del `Sidebar` | `a11y`, `wcag-aa`, `landmarks`, `html` | ✅ Resuelto |
| `AUD-005` | 🟠 Alto | Accesibilidad | `[a11y/Mobile]` Drawer móvil de `Sidebar` enfocable oculto, sin `Escape`/ARIA y botón solapando cabeceras | `a11y`, `mobile`, `navigation`, `ux` | ✅ Resuelto |
| `AUD-006` | 🟠 Alto | Mejora UI/UX | `[UI/UX]` `ThemeSwitcher` abre hacia arriba y queda recortado fuera de viewport en `/tickets/status` | `ui`, `ux`, `dropdown`, `responsive` | ✅ Resuelto |
| `AUD-007` | 🟠 Alto | Accesibilidad | `[a11y]` Controles de búsqueda/filtro sin `<label>`/`aria-label` y errores sin `role="alert"` | `a11y`, `wcag-aa`, `forms` | ✅ Resuelto |
| `AUD-008` | 🟠 Alto | Bug | `[Edge Cases]` Tabla de `audit-logs` recortada sin scroll/empty state y `.errorMessage` solapando contenido en `320px` | `qa`, `mobile`, `edge-cases`, `responsive` | ✅ Resuelto |
| `AUD-009` | 🟡 Medio | Mejora UI/UX | `[UX]` Enlaces en `Sidebar` visibles para roles sin permiso generando redirecciones sin salida | `ux`, `rbac`, `navigation` | ✅ Resuelto |
| `AUD-010` | 🟡 Medio | Mejora UI/UX | `[UX/Frontend]` `NotificationBell` sin `Escape`, parpadeo táctil por hover y promesas sin manejo de errores | `ux`, `a11y`, `mobile`, `error-handling` | ✅ Resuelto |
| `AUD-011` | 🟡 Medio | Mejora UI/UX | `[UX/Mobile]` Landing oculta menú de navegación y CTA secundario en móvil sin drawer alternativo | `ux`, `mobile`, `responsive`, `navigation` | ✅ Resuelto |
| `AUD-012` | 🟡 Medio | Accesibilidad | `[a11y]` `outline: none` rompe Windows High Contrast Mode e `id="modal-title"` estático en `Modal` | `a11y`, `wcag-aa`, `focus`, `modal` | ✅ Resuelto |
| `AUD-013` | 🟡 Medio | Deuda Técnica | `[Frontend/Perf]` Animación `fadeInUp` con `transform` en `.mainContent` degrada LCP y rompe `position: fixed` | `frontend`, `performance`, `lcp`, `css` | ✅ Resuelto |
| `AUD-014` | 🔵 Bajo | Deuda Técnica | `[Frontend/UI]` Token `--color-text-muted` sin definir, `@keyframes pulse` duplicado e inconsistencia de marca | `frontend`, `design-system`, `css`, `branding` | ✅ Resuelto |
| `AUD-015` | 🔵 Bajo | Mejora UI/UX | `[UX/a11y]` Envío vacío silencioso en `/tickets/status` y `aria-label` genérico en notificaciones | `ux`, `a11y`, `forms` | ✅ Resuelto |
