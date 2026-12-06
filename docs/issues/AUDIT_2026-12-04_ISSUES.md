# Auditoría Frontend, UI/UX y Accesibilidad (WCAG 2.1 AA) — 2026-12-04

## 1. Resumen Ejecutivo

- **Estado Inicial (Auditoría):** BLOQUEADO
- **Estado Actual (Post-Remediación):** APROBADO (15/15 issues corregidos y verificados)
- **Puntuación Inicial (1-10):** Frontend: 6 | a11y: 5 | UX: 6 | UI: 6 | Edge Cases: 5
- **Conteo de Issues:** 🔴 Críticos: 3 | 🟠 Altos: 5 | 🟡 Medios: 5 | 🔵 Bajos: 2
- **Conclusión rápida:** Los bloqueadores críticos de layout en recuperación de contraseña, contraste 1:1 en modo oscuro y accesibilidad por teclado en tablas/modales fueron resueltos y cubiertos con pruebas unitarias.

---

## 2. Listado Completo de Issues

### `AUD-001`
- **ID:** `AUD-001`
- **Título:** `[UI/Frontend] Clases CSS inexistentes rompen layout e iconos SVG en /forgot-password y /reset-password`
- **Tipo:** `Bug`
- **Prioridad / Severidad:** `🔴 Crítico`
- **Estado:** `✅ Resuelto (2026-12-04)`
- **Etiquetas (Labels):** `frontend`, `ui`, `css`, `auth`, `critical`
- **Componente / Ubicación:** `src/app/forgot-password/page.tsx`, `src/app/reset-password/page.tsx`, `src/app/login/login.module.css`
- **Entorno:** Desktop / Mobile / Todos los navegadores
- **Descripción:** Ambas páginas referenciaban clases inexistentes en `login.module.css` (`contentWrapper`, `loginCard`, `brandHeader`, `brandLogo`, `brandTitle`, `brandSubtitle`, `inputWrapper`, `backIcon`, `errorIcon`, `submitIcon`), provocando tarjetas sin estilos, SVGs expandiéndose a ancho completo y texto blanco invisible en modo claro en el fallback de `Suspense`.
- **Pasos para reproducir:**
  1. Navegar a `/forgot-password` o `/reset-password` en tema claro.
  2. Inspeccionar tarjeta, iconos SVG y estado de carga.
- **Resultado Actual (Previo):** Layout roto, SVGs gigantes y texto de carga invisible en light mode.
- **Resultado Esperado:** Tarjeta centrada con glassmorphism consistente con `/login`, SVGs dimensionados y textos legibles en todos los temas.
- **Criterios de Aceptación (DoD):**
  - [x] Todas las clases referenciadas existen en `login.module.css`.
  - [x] Todos los SVGs decorativos tienen `width`, `height` y `aria-hidden="true"`.
  - [x] Mensajes de éxito y fallback de `Suspense` utilizan tokens temáticos legibles en light y dark mode.
- **Resolución Aplicada:** Alineación de clases (`cardWrapper`, `card`, `header`, `iconWrapper`, `title`, `subtitle`, `inputContainer`, `backNav`, `backLink`, `successMessage`, `loadingText`, `linkButton`), tipado estricto y limpieza de estilos inline en `forgot-password/page.tsx`, `reset-password/page.tsx` y `login.module.css`.
- **Esfuerzo Estimado:** `S (1-2h)`

---

### `AUD-002`
- **ID:** `AUD-002`
- **Título:** `[a11y] Contraste ~1:1 en Dark Mode en Landing y estilos inline claros en audit-logs y availability`
- **Tipo:** `Accesibilidad`
- **Prioridad / Severidad:** `🔴 Crítico`
- **Estado:** `✅ Resuelto (2026-12-04)`
- **Etiquetas (Labels):** `a11y`, `wcag-aa`, `dark-mode`, `contrast`, `ui`
- **Componente / Ubicación:** `src/app/page.module.css`, `src/app/dashboard/admin/audit-logs/page.tsx`, `src/app/dashboard/technicians/[id]/availability/page.tsx`
- **Entorno:** Desktop / Mobile / Tema `dark` y `dark-colorblind`
- **Descripción:** En modo oscuro, `--color-text-primary` (claro) se usaba como fondo de `.hero`/`.footer` y color de texto sobre fondo blanco en `.searchInput`, produciendo contraste cercano a 1:1. Además, `audit-logs` y `availability` usaban `backgroundColor: 'white'` y grises claros hardcodeados con texto claro del tema oscuro.
- **Pasos para reproducir:**
  1. Activar tema `Dark` o `Dark Colorblind`.
  2. Abrir `/`, `/dashboard/admin/audit-logs` y `/dashboard/technicians/[id]/availability`.
- **Resultado Actual (Previo):** Texto blanco sobre blanco en buscador hero y tablas/tarjetas ilegibles en modo oscuro.
- **Resultado Esperado:** Contraste mínimo WCAG 2.1 AA (≥4.5:1 texto normal, ≥3:1 componentes UI) en todos los temas.
- **Criterios de Aceptación (DoD):**
  - [x] `.hero`, `.searchInput`, `.bannerCard`, `.footer` y botones de la landing mantienen contraste AA en light, dark y dark-colorblind.
  - [x] `audit-logs` y `availability` usan CSS Modules con variables semánticas (`--color-surface`, `--color-text-primary`, `--color-border-medium`).
- **Resolución Aplicada:** Definición de superficies oscuras invariantes en `src/app/page.module.css` y creación de `audit-logs.module.css` y `availability.module.css`.
- **Esfuerzo Estimado:** `M (2-4h)`

---

### `AUD-003`
- **ID:** `AUD-003`
- **Título:** `[a11y] Ordenamiento y filas clicables de DataTable inaccesibles por teclado y modales custom sin ARIA en SalesHistoryClient`
- **Tipo:** `Accesibilidad`
- **Prioridad / Severidad:** `🔴 Crítico`
- **Estado:** `✅ Resuelto (2026-12-04)`
- **Etiquetas (Labels):** `a11y`, `wcag-aa`, `keyboard`, `modal`, `frontend`
- **Componente / Ubicación:** `src/components/ui/DataTable.tsx`, `src/components/ui/DataTable.module.css`, `src/app/dashboard/pos/history/SalesHistoryClient.tsx`
- **Entorno:** Desktop / Navegación solo teclado y lectores de pantalla
- **Descripción:** `DataTable` adjuntaba `onClick` directamente a `<th>` y `<tr>` sin controles enfocables ni soporte `Enter`/`Space`. `SalesHistoryClient` implementaba dos modales custom con `<div>` sin `role="dialog"`, `aria-modal`, `Escape` ni focus trap.
- **Pasos para reproducir:**
  1. Navegar con `Tab` sobre una tabla `DataTable` intentando ordenar columnas o abrir filas.
  2. Abrir el modal de detalle o anulación en `/dashboard/pos/history` y pulsar `Escape` o `Tab`.
- **Resultado Actual (Previo):** Imposible ordenar o activar filas con teclado; el foco escapa de los modales y `Escape` no los cierra.
- **Resultado Esperado:** Ordenamiento con `<button type="button">`, filas activables con `Enter`/`Space` y modales accesibles con focus trap y cierre con `Escape`.
- **Criterios de Aceptación (DoD):**
  - [x] Cabeceras ordenables usan `<button type="button">` nativo con `:focus-visible` y `aria-sort`.
  - [x] Filas clicables tienen `tabIndex={0}` y responden a `Enter`/`Space` sin interferir con botones internos.
  - [x] `SalesHistoryClient` utiliza el componente `<Modal>` accesible para detalle y anulación.
- **Resolución Aplicada:** Refactorización de `DataTable.tsx` / `DataTable.module.css`, migración a `<Modal>` en `SalesHistoryClient.tsx` y nuevas pruebas en `DataTable.test.tsx`.
- **Esfuerzo Estimado:** `M (2-4h)`

---

### `AUD-004`
- **ID:** `AUD-004`
- **Título:** `[a11y] Landmarks <main> anidados y skip-link sin omitir navegación del Sidebar`
- **Tipo:** `Accesibilidad`
- **Prioridad / Severidad:** `🟠 Alto`
- **Estado:** `✅ Resuelto (2026-12-04)`
- **Etiquetas (Labels):** `a11y`, `wcag-aa`, `landmarks`, `html`
- **Componente / Ubicación:** `src/app/layout.tsx`, `src/app/dashboard/layout.tsx`, `src/app/page.tsx`, `src/app/login/page.tsx`, `src/app/forgot-password/page.tsx`, `src/app/reset-password/page.tsx`, `src/app/tickets/status/TicketSearchClient.tsx`, `src/app/dashboard/tickets/[id]/ticket80mm/page.tsx`
- **Entorno:** Todos los entornos
- **Descripción:** `RootLayout` envolvía toda la aplicación en `<main id="main-content">`, produciendo `<main>` anidados en `/dashboard`, `/login`, `/forgot-password`, `/reset-password` y `/ticket80mm`, además de impedir que el skip-link saltara el `<Sidebar>` o `<header>`.
- **Pasos para reproducir:**
  1. Inspeccionar el árbol de landmarks ARIA en `/dashboard` o `/login`.
  2. Activar "Saltar al contenido principal" en `/dashboard`.
- **Resultado Actual (Previo):** Múltiples `<main>` anidados; el foco caía antes del `Sidebar`.
- **Resultado Esperado:** Exactamente un `<main id="main-content" tabIndex={-1}>` por vista, ubicado después de la navegación principal.
- **Criterios de Aceptación (DoD):**
  - [x] Eliminado `<main>` externo en `RootLayout` y `<main>` interno en `ticket80mm`.
  - [x] Todas las rutas públicas y `dashboard/layout.tsx` exponen exactamente un `<main id="main-content" tabIndex={-1}>`.
- **Resolución Aplicada:** Movido el landmark `<main id="main-content" tabIndex={-1}>` a `dashboard/layout.tsx` y a cada página pública raíz.
- **Esfuerzo Estimado:** `S (1-2h)`

---

### `AUD-005`
- **ID:** `AUD-005`
- **Título:** `[a11y/Mobile] Drawer móvil de Sidebar enfocable oculto, sin Escape/ARIA y botón solapando cabeceras`
- **Tipo:** `Accesibilidad`
- **Prioridad / Severidad:** `🟠 Alto`
- **Estado:** `✅ Resuelto (2026-12-04)`
- **Etiquetas (Labels):** `a11y`, `mobile`, `navigation`, `ux`
- **Componente / Ubicación:** `src/components/dashboard/Sidebar.tsx`, `src/components/dashboard/TopNav.module.css`
- **Entorno:** Mobile (`< 768px`)
- **Descripción:** El `<aside>` oculto fuera de pantalla con `translateX(-100%)` permanecía en el orden de tabulación; faltaban `aria-expanded`, `aria-controls`, `aria-current="page"`, cierre con `Escape` y margen de seguridad en `TopNav` para el botón fijo `.mobileToggle`.
- **Pasos para reproducir:**
  1. Abrir `/dashboard` en viewport móvil (`375px`).
  2. Pulsar `Tab` con el menú cerrado y comprobar foco invisible; abrir menú y pulsar `Escape`.
- **Resultado Actual (Previo):** Foco atrapado en enlaces fuera de pantalla; sin cierre con `Escape`; botón fijo solapando la parte superior izquierda.
- **Resultado Esperado:** Drawer inerte cuando está cerrado en móvil, cierre con `Escape`, atributos ARIA completos y espacio reservado en `TopNav`.
- **Criterios de Aceptación (DoD):**
  - [x] `<aside>` recibe `inert` y `aria-hidden` cuando está cerrado en móvil.
  - [x] Toggle tiene `type="button"`, `aria-expanded` y `aria-controls="dashboard-sidebar"`.
  - [x] `Escape` cierra el drawer y devuelve el foco al botón toggle; links activos tienen `aria-current="page"`.
  - [x] `TopNav` reserva margen izquierdo en móvil (`padding-left: 3.75rem`).
- **Resolución Aplicada:** Actualizados `Sidebar.tsx`, `TopNav.module.css` y pruebas en `Sidebar.test.tsx`.
- **Esfuerzo Estimado:** `S (1-2h)`

---

### `AUD-006`
- **ID:** `AUD-006`
- **Título:** `[UI/UX] ThemeSwitcher abre hacia arriba y queda recortado fuera de viewport en /tickets/status`
- **Tipo:** `Mejora UI/UX`
- **Prioridad / Severidad:** `🟠 Alto`
- **Estado:** `✅ Resuelto (2026-12-04)`
- **Etiquetas (Labels):** `ui`, `ux`, `dropdown`, `responsive`
- **Componente / Ubicación:** `src/components/ui/ThemeSwitcher.tsx`, `src/components/ui/ThemeSwitcher.module.css`, `src/app/tickets/status/TicketSearchClient.tsx`
- **Entorno:** Desktop / Mobile en `/tickets/status`
- **Descripción:** `.dropdown` estaba fijado con `bottom: calc(100% + var(--spacing-1))`, pensado solo para el pie del `Sidebar`. Al usarse en la barra superior de `/tickets/status`, el menú se desplegaba fuera del borde superior de la ventana.
- **Pasos para reproducir:**
  1. Ir a `/tickets/status`.
  2. Hacer clic en el selector de tema en la barra superior.
- **Resultado Actual (Previo):** Opciones de tema recortadas arriba del viewport.
- **Resultado Esperado:** Menú desplegado hacia abajo en barras superiores y hacia arriba en el pie del `Sidebar`.
- **Criterios de Aceptación (DoD):**
  - [x] `ThemeSwitcher` acepta prop `placement?: 'up' | 'down'`.
  - [x] `/tickets/status` usa `placement="down"` y muestra todas las opciones dentro del viewport.
  - [x] `Escape` devuelve el foco al botón disparador.
- **Resolución Aplicada:** Añadidas clases `.dropdownUp` / `.dropdownDown` y prop `placement` en `ThemeSwitcher`, aplicada en `TicketSearchClient.tsx` y `Sidebar.tsx`.
- **Esfuerzo Estimado:** `XS (<1h)`

---

### `AUD-007`
- **ID:** `AUD-007`
- **Título:** `[a11y] Controles de búsqueda/filtro sin <label>/aria-label y errores sin role="alert"`
- **Tipo:** `Accesibilidad`
- **Prioridad / Severidad:** `🟠 Alto`
- **Estado:** `✅ Resuelto (2026-12-04)`
- **Etiquetas (Labels):** `a11y`, `wcag-aa`, `forms`
- **Componente / Ubicación:** `src/app/tickets/status/TicketSearchClient.tsx`, `src/app/dashboard/pos/POSClient.tsx`, `src/app/dashboard/pos/history/SalesHistoryClient.tsx`
- **Entorno:** Todos los entornos / Lectores de pantalla
- **Descripción:** Varios campos críticos dependían únicamente de `placeholder` sin nombre accesible asociado (`<label htmlFor>` o `aria-label`), y el mensaje de error de búsqueda en `/tickets/status` carecía de `role="alert"`, `aria-invalid` y `aria-describedby`.
- **Pasos para reproducir:**
  1. Inspeccionar árbol de accesibilidad en `/tickets/status`, `/dashboard/pos` y `/dashboard/pos/history`.
- **Resultado Actual (Previo):** Controles anunciados sin etiqueta accesible y errores no anunciados dinámicamente.
- **Resultado Esperado:** Cada control de formulario posee nombre accesible y los errores se anuncian con `role="alert"`.
- **Criterios de Aceptación (DoD):**
  - [x] `TicketSearchClient` asocia `<label className="sr-only">`, `aria-invalid`, `aria-describedby` y `role="alert"`.
  - [x] `POSClient` etiqueta búsqueda de producto y vincula `<label htmlFor="pos-customer-search">`.
  - [x] `SalesHistoryClient` etiqueta buscador, filtro de estado y `<textarea id="void-reason">`.
- **Resolución Aplicada:** Actualizados `TicketSearchClient.tsx`, `POSClient.tsx`, `SalesHistoryClient.tsx` y pruebas en `TicketSearchClient.test.tsx`.
- **Esfuerzo Estimado:** `S (1-2h)`

---

### `AUD-008`
- **ID:** `AUD-008`
- **Título:** `[Edge Cases] Tabla de audit-logs recortada sin scroll/empty state y .errorMessage solapando contenido en 320px`
- **Tipo:** `Bug`
- **Prioridad / Severidad:** `🟠 Alto`
- **Estado:** `✅ Resuelto (2026-12-04)`
- **Etiquetas (Labels):** `qa`, `mobile`, `edge-cases`, `responsive`
- **Componente / Ubicación:** `src/app/dashboard/admin/audit-logs/page.tsx`, `src/app/dashboard/admin/audit-logs/audit-logs.module.css`, `src/app/tickets/status/status.module.css`
- **Entorno:** Mobile `320px` – `768px`
- **Descripción:** La tabla de `audit-logs` tenía `overflow: hidden` cortando columnas en móvil y no mostraba mensaje de estado vacío cuando `logs.length === 0` (además perdía el filtro `action` al paginar). En `/tickets/status`, `.errorMessage` con `position: absolute; top: 100%` se superponía sobre `.demoContainer` en viewports estrechos.
- **Pasos para reproducir:**
  1. Abrir `/dashboard/admin/audit-logs` en viewport de `375px` o con 0 registros.
  2. Abrir `/tickets/status` en `320px` y provocar un error de búsqueda.
- **Resultado Actual (Previo):** Columnas recortadas sin scroll, tabla vacía sin mensaje y error solapando botones demo.
- **Resultado Esperado:** Scroll horizontal suave, empty state explícito y mensajes de error en flujo normal sin colisiones.
- **Criterios de Aceptación (DoD):**
  - [x] `audit-logs` envuelve la tabla en `.tableScroll` con `overflow-x: auto`, muestra empty state y preserva `action` en paginación.
  - [x] `.errorMessage` en `status.module.css` fluye normalmente en el documento y `.navbar` soporta `flex-wrap: wrap`.
- **Resolución Aplicada:** Actualizados `audit-logs/page.tsx`, `audit-logs.module.css` y `status.module.css`.
- **Esfuerzo Estimado:** `S (1-2h)`

---

### `AUD-009`
- **ID:** `AUD-009`
- **Título:** `[UX] Enlaces en Sidebar visibles para roles sin permiso generando redirecciones callejón sin salida`
- **Tipo:** `Mejora UI/UX`
- **Prioridad / Severidad:** `🟡 Medio`
- **Estado:** `✅ Resuelto (2026-12-04)`
- **Etiquetas (Labels):** `ux`, `rbac`, `navigation`
- **Componente / Ubicación:** `src/components/dashboard/Sidebar.tsx`
- **Entorno:** Todos los entornos (roles `TECHNICIAN`, `MANAGER`, `SUPER_ADMIN`)
- **Descripción:** El `Sidebar` mostraba `Reportes` a `TECHNICIAN` (que redirige inmediatamente a `/dashboard`) y restringía `Plantillas` únicamente a `userRole === 'ADMIN'` (excluyendo a `SUPER_ADMIN` y `MANAGER` que sí tienen permiso `canManageTemplates`).
- **Pasos para reproducir:**
  1. Iniciar sesión como `TECHNICIAN` y hacer clic en `Reportes` en el Sidebar.
  2. Iniciar sesión como `MANAGER` o `SUPER_ADMIN` y buscar `Plantillas`.
- **Resultado Actual (Previo):** Enlaces inconsistentes con la matriz `ROLE_PERMISSIONS`.
- **Resultado Esperado:** El menú muestra solo accesos coherentes con el rol autenticado.
- **Criterios de Aceptación (DoD):**
  - [x] `Reportes` se oculta para `TECHNICIAN`.
  - [x] `Plantillas` es visible para `SUPER_ADMIN`, `ADMIN` y `MANAGER`.
  - [x] Cubierto con pruebas unitarias en `Sidebar.test.tsx`.
- **Resolución Aplicada:** Conjuntos de roles `REPORT_VIEWER_ROLES` y `TEMPLATE_MANAGER_ROLES` en `Sidebar.tsx` y pruebas RBAC en `Sidebar.test.tsx`.
- **Esfuerzo Estimado:** `XS (<1h)`

---

### `AUD-010`
- **ID:** `AUD-010`
- **Título:** `[UX/Frontend] NotificationBell sin Escape, parpadeo táctil por hover y promesas sin manejo de errores`
- **Tipo:** `Mejora UI/UX`
- **Prioridad / Severidad:** `🟡 Medio`
- **Estado:** `✅ Resuelto (2026-12-04)`
- **Etiquetas (Labels):** `ux`, `a11y`, `mobile`, `error-handling`
- **Componente / Ubicación:** `src/components/dashboard/NotificationBell.tsx`
- **Entorno:** Desktop / Touch Mobile
- **Descripción:** El panel de notificaciones se abría con `onMouseEnter` incluso en dispositivos táctiles (causing double-tap/flicker al tocar), no se cerraba con `Escape` y llamaba a `markMyNotificationAsRead` / `markAllMyNotificationsAsRead` sin `try/catch`.
- **Pasos para reproducir:**
  1. Abrir el panel de notificaciones y presionar `Escape`.
  2. Simular fallo de red al marcar una notificación como leída.
- **Resultado Actual (Previo):** `Escape` ignorado y promesa rechazada no manejada.
- **Resultado Esperado:** Cierre con `Escape`, hover exclusivo para puntero fino y notificación de error mediante toast si falla la acción.
- **Criterios de Aceptación (DoD):**
  - [x] `Escape` cierra el panel y retorna el foco al botón de campana.
  - [x] `onMouseEnter`/`onMouseLeave` solo actúan cuando `(hover: hover) and (pointer: fine)` coincide.
  - [x] Acciones async envueltas en `try/catch` con `addToast(..., 'ERROR')`.
- **Resolución Aplicada:** Actualizado `NotificationBell.tsx` y añadidos tests en `NotificationBell.test.tsx`.
- **Esfuerzo Estimado:** `S (1-2h)`

---

### `AUD-011`
- **ID:** `AUD-011`
- **Título:** `[UX/Mobile] Landing oculta menú de navegación y CTA secundario en móvil sin drawer alternativo`
- **Tipo:** `Mejora UI/UX`
- **Prioridad / Severidad:** `🟡 Medio`
- **Estado:** `✅ Resuelto (2026-12-04)`
- **Etiquetas (Labels):** `ux`, `mobile`, `responsive`, `navigation`
- **Componente / Ubicación:** `src/app/page.tsx`, `src/app/page.module.css`, `src/components/home/LandingHeader.tsx`
- **Entorno:** Mobile / Tablet (`< 900px`)
- **Descripción:** Las media queries ocultaban `.navMenu` (`< 900px`) y `.navBtnSecondary` (`< 768px`) sin ofrecer ningún botón de menú móvil ni navegación alternativa.
- **Pasos para reproducir:**
  1. Abrir `/` en viewport de `375px` o `768px`.
- **Resultado Actual (Previo):** Enlaces de secciones y acceso "Consultar Ticket" desaparecían del encabezado.
- **Resultado Esperado:** Botón de menú móvil accesible que despliega los enlaces de navegación y ambos CTAs.
- **Criterios de Aceptación (DoD):**
  - [x] Botón toggle visible en `< 900px` con `aria-expanded`, `aria-controls` y cierre con `Escape`.
  - [x] El drawer móvil incluye enlaces a secciones (`Servicios`, `Funciones`, `Flujo Operativo`, `Equipo`) y botones de `Consultar Ticket` y `Acceso al Taller`.
- **Resolución Aplicada:** Creación de `LandingHeader.tsx`, integración en `page.tsx` y estilos responsivos en `page.module.css`.
- **Esfuerzo Estimado:** `S (1-2h)`

---

### `AUD-012`
- **ID:** `AUD-012`
- **Título:** `[a11y] outline: none rompe Windows High Contrast Mode e id="modal-title" estático en Modal`
- **Tipo:** `Accesibilidad`
- **Prioridad / Severidad:** `🟡 Medio`
- **Estado:** `✅ Resuelto (2026-12-04)`
- **Etiquetas (Labels):** `a11y`, `wcag-aa`, `focus`, `modal`
- **Componente / Ubicación:** `src/components/ui/Modal.tsx`, `src/app/globals.css`, `src/app/login/login.module.css`, `src/app/page.module.css`, `src/app/tickets/status/status.module.css`, `src/app/dashboard/pos/history/history.module.css`, `src/components/ui/Form.module.css`
- **Entorno:** Windows High Contrast / Forced Colors / Múltiples modales
- **Descripción:** `outline: none` en campos de formulario elimina el indicador de foco en modo Forced Colors (donde `box-shadow` se suprime). Además, `Modal.tsx` usaba un `id="modal-title"` fijo que puede colisionar si coexisten dos instancias.
- **Pasos para reproducir:**
  1. Emular `forced-colors: active` y tabular por campos de formulario.
  2. Montar dos instancias de `<Modal>`.
- **Resultado Actual (Previo):** Campos sin borde de foco visible en Forced Colors e IDs duplicados en DOM.
- **Resultado Esperado:** `outline: 2px solid transparent` visible en Forced Colors e ID único por modal mediante `useId()`.
- **Criterios de Aceptación (DoD):**
  - [x] Reemplazado `outline: none` por `outline: 2px solid transparent; outline-offset: 2px;` en controles principales.
  - [x] `Modal.tsx` usa `useId()` para vincular `aria-labelledby` y `<h2 id={titleId}>`.
- **Resolución Aplicada:** Actualizados `Modal.tsx` y hojas de estilos globales/modulares.
- **Esfuerzo Estimado:** `XS (<1h)`

---

### `AUD-013`
- **ID:** `AUD-013`
- **Título:** `[Frontend/Perf] Animación fadeInUp con transform en .mainContent degrada LCP y rompe position: fixed`
- **Tipo:** `Deuda Técnica`
- **Prioridad / Severidad:** `🟡 Medio`
- **Estado:** `✅ Resuelto (2026-12-04)`
- **Etiquetas (Labels):** `frontend`, `performance`, `lcp`, `css`
- **Componente / Ubicación:** `src/app/dashboard/dashboard.module.css`
- **Entorno:** Desktop / Mobile en `/dashboard/*`
- **Descripción:** `.mainContent` aplicaba `animation: fadeInUp 0.6s` iniciando en `opacity: 0; transform: translateY(20px)`, retrasando la pintura del elemento LCP y creando un containing block que altera descendientes con `position: fixed`.
- **Pasos para reproducir:**
  1. Cargar cualquier ruta `/dashboard/*` y medir LCP / revisar `transform` en `.mainContent`.
- **Resultado Actual (Previo):** Contenido oculto inicialmente durante 600ms con animación de transformación.
- **Resultado Esperado:** Pintado inmediato del contenido principal sin `transform` en el contenedor raíz.
- **Criterios de Aceptación (DoD):**
  - [x] Removida la propiedad `animation: fadeInUp` y `@keyframes fadeInUp` de `dashboard.module.css`.
- **Resolución Aplicada:** Limpieza de `.mainContent` en `src/app/dashboard/dashboard.module.css`.
- **Esfuerzo Estimado:** `XS (<1h)`

---

### `AUD-014`
- **ID:** `AUD-014`
- **Título:** `[Frontend/UI] Token --color-text-muted sin definir, @keyframes pulse duplicado e inconsistencia de marca`
- **Tipo:** `Deuda Técnica`
- **Prioridad / Severidad:** `🔵 Bajo`
- **Estado:** `✅ Resuelto (2026-12-04)`
- **Etiquetas (Labels):** `frontend`, `design-system`, `css`, `branding`
- **Componente / Ubicación:** `src/app/globals.css`, `src/app/login/login.module.css`, `src/components/dashboard/Sidebar.tsx`, `src/app/tickets/status/TicketSearchClient.tsx`
- **Entorno:** Todos los entornos
- **Descripción:** Múltiples módulos usaban `var(--color-text-muted)` pero solo existía dentro de `@media (prefers-contrast: high)`; `login.module.css` declaraba dos `@keyframes pulse` con el mismo nombre; el branding visible alternaba entre `FIX Workshop` y `FIX-AI`.
- **Pasos para reproducir:**
  1. Inspeccionar estilos computados de `.pagination` / `StatCard` en modo normal (sin high contrast).
  2. Revisar nombre de marca en Landing, Login, Sidebar y `/tickets/status`.
- **Resultado Actual (Previo):** Token no resuelto, colisión de keyframes y nombres de marca inconsistentes.
- **Resultado Esperado:** Token definido en los 3 temas, keyframes con nombres únicos y branding unificado (`FIX Workshop`).
- **Criterios de Aceptación (DoD):**
  - [x] `--color-text-muted` definido en `:root`, `[data-theme="dark"]` y `[data-theme="dark-colorblind"]`.
  - [x] Keyframes renombrados a `blobPulse` e `iconPulse` en `login.module.css`.
  - [x] Marca visible unificada a `FIX Workshop` en `Sidebar.tsx` y `TicketSearchClient.tsx`.
- **Resolución Aplicada:** Actualizados `globals.css`, `login.module.css`, `Sidebar.tsx` y `TicketSearchClient.tsx`.
- **Esfuerzo Estimado:** `XS (<1h)`

---

### `AUD-015`
- **ID:** `AUD-015`
- **Título:** `[UX/a11y] Envío vacío silencioso en /tickets/status y aria-label genérico en notificaciones`
- **Tipo:** `Mejora UI/UX`
- **Prioridad / Severidad:** `🔵 Bajo`
- **Estado:** `✅ Resuelto (2026-12-04)`
- **Etiquetas (Labels):** `ux`, `a11y`, `forms`
- **Componente / Ubicación:** `src/app/tickets/status/TicketSearchClient.tsx`, `src/components/dashboard/NotificationBell.tsx`
- **Entorno:** Todos los entornos
- **Descripción:** Al pulsar "Buscar" con el campo vacío en `/tickets/status`, el formulario retornaba silenciosamente sin retroalimentación. En `NotificationBell`, todos los botones de marcar como leída compartían exactamente `aria-label="Marcar como leída"`, dificultando distinguir ítems en lectores de pantalla.
- **Pasos para reproducir:**
  1. En `/tickets/status`, pulsar "Buscar" sin escribir texto.
  2. Abrir `NotificationBell` con 2+ notificaciones no leídas e inspeccionar los `aria-label`.
- **Resultado Actual (Previo):** Sin respuesta visual/sonora al enviar vacío y botones ambiguos en lista de notificaciones.
- **Resultado Esperado:** Mensaje de validación accesible con foco al campo y `aria-label` único por notificación.
- **Criterios de Aceptación (DoD):**
  - [x] Envío vacío muestra alerta `'Por favor ingresa un ID o código de ticket.'` y devuelve foco al input.
  - [x] Botones de notificación usan `aria-label='Marcar "<título>" como leída'`.
  - [x] Verificado en `TicketSearchClient.test.tsx` y `NotificationBell.test.tsx`.
- **Resolución Aplicada:** Actualizados `TicketSearchClient.tsx`, `NotificationBell.tsx` y sus suites de prueba.
- **Esfuerzo Estimado:** `XS (<1h)`
