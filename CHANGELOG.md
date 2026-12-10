# Changelog - FIX-AI-NEXT

Registro de cambios y nuevas funcionalidades implementadas en el proyecto.

---

## [Sprint 2026-12-10] - Estabilización y Trazabilidad CI/CD (GitHub Actions + Vercel)

### 🔧 Correcciones de Infraestructura y Pruebas Remotas
- **Instalación reproducible**: sincronizados `package.json` y `package-lock.json` en `c5063ee` y `18e14d3`; añadida la dependencia E2E `@axe-core/playwright` en `186cb40`.
- **Validación y audit**: permitidos los tokens de `next/font` en `b38971f` y establecido `npm audit` como informativo en `42f44b5` mientras no exista corrección disponible para determinados advisories.
- **PostgreSQL/integración**: ajustados timeout y clasificación de errores de concurrencia en `db15cc3` y `1917375`.
- **Arranque y Playwright**: ampliado el smoke check a 90 segundos en `970e164` y habilitada la reutilización del servidor CI en `820734c`. El ajuste `9a98fda` reabrió el conflicto del puerto 3000 en el run `48633457698`; `fc559ff` lo revirtió y restauró la configuración remota estable.

### 📊 Estado Verificado
- **Vercel**: commit `186cb40` desplegado en producción con estado `Ready` y endpoints de salud operativos.
- **GitHub Actions**: TypeScript, ESLint, Vitest, build e integración avanzaron correctamente; queda pendiente el setup de autenticación E2E, que permanece en `/login` en vez de llegar a `/dashboard` en el run `48612418546`.
- **Trazabilidad**: documentados los commits, runs remotos, diferencias de entorno y criterios de validación en [CI_GITHUB_VERCEL_ALIGNMENT.md](docs/guides/CI_GITHUB_VERCEL_ALIGNMENT.md).

---

## [Sprint 2026-12-09] - Ola 6 (Módulos Nuevos `#108`, Onboarding Público `#86`, Multi-Idioma ES/EN `#87` y RLS Físico Neon `#88`)

### 🚀 Nuevos Módulos y Funcionalidades v2.1 (`52/52` Issues Completados)
- **`#108` (Órdenes de Compra, Especializaciones y Sesiones/Presencia)**:
  - Implementadas Server Actions (`getPurchaseOrders`, `createPurchaseOrder`, `updatePurchaseOrderStatus`) en `src/lib/purchase-order-actions.ts` y vista compacta en `/dashboard/parts/purchase-orders` con incremento atómico de stock (`Part.quantity`) y actualización de `cost` al recibir una orden (`RECEIVED`).
  - Añadida gestión de especializaciones técnicas (`toggleTechnicianSpecialization` en `src/lib/technician-actions.ts` y `TechnicianSpecializationsPanel.tsx` en `/dashboard/technicians/[id]/availability`).
  - Integrado monitoreo y revocación de sesiones activas (`SessionLog`) y presencia en tiempo real (`UserPresence`) en `src/lib/audit-actions.ts` y `/dashboard/admin/audit-logs`.
- **`#86` (Onboarding Público Multi-Tenant `/register`)**: Creada ruta pública `/register` y Server Action `registerWorkshop` (`src/lib/actions/auth-actions.ts`) con rate-limiting por IP, validación Zod + `PASSWORD_POLICY` y creación transaccional de `Tenant`, `TenantSettings` e usuario `ADMIN`.
- **`#87` (Soporte Multi-Idioma ES/EN)**: Añadidos `LocaleContext.tsx` y `LocaleSwitcher.tsx` en `TopNav` con persistencia en `localStorage` y cookie `NEXT_LOCALE`.
- **`#88` (RLS Físico en PostgreSQL/Neon)**: Creada migración idempotente `prisma/migrations/20261209063000_ola6_neon_rls_policies/migration.sql` con políticas `tenant_isolation_policy` sobre las 19 tablas multi-tenant y helpers `runWithTenantRlsContext` / `runWithSystemContext` en `src/lib/system-prisma.ts`.

---

## [Sprint 2026-12-08] - Ola 5 (Integridad BD/Neon, Clean Architecture, Secuencias Atómicas, Tests y DevOps)

### 🏗️ Arquitectura Limpia e Integridad de Datos (`#114`, `#115`, `#116`, `#118`, `#94`)
- **`#114` (Repositorios y Desacoplamiento)**: Conectados los 6 repositorios Prisma (`User`, `Invoice`, `CashRegister`, `AuditLog`, `ServiceTemplate`, `TenantSettings`) con inyección opcional en sus Use Cases; eliminado el acoplamiento inverso `BillingUseCases -> cash-register-actions` ejecutando `RegisterInvoicePaymentInCashUseCase` atómicamente dentro de la misma transacción `$transaction`.
- **`#115` (Secuencias Atómicas)**: Creadas tablas de secuencia por tenant/año (`invoice_sequences`, `payment_sequences`, `quotation_sequences`, `credit_note_sequences`), helper `src/lib/document-sequences.ts` (`INSERT ... ON CONFLICT DO UPDATE RETURNING`) y triggers SQL de respaldo para `INV-`, `PAY-`, `COT-` y `NC-`.
- **`#116` (Integridad Referencial y Guardas de Eliminación)**: Añadidas reglas explícitas `onDelete: Cascade`/`SetNull` en `prisma/schema.prisma` y validación de dependencias históricas en `DeleteUserUseCase`, `DeletePartUseCase` y `DeleteServiceTemplateUseCase`.
- **`#118` + `#94` (Esquema y Migración Consolidada Neon)**: Consolidada migración idempotente `prisma/migrations/20261208210000_ola5_schema_sequences_integrity/migration.sql` con índices compuestos `[tenantId, ...]`, `User.@@unique([email, tenantId])`, `PasswordResetToken @@map("password_reset_tokens")`, `ServiceTemplate.defaultPriority` como enum `TicketPriority` y `TechnicianUnavailability.tenantId`.

### 🧪 Cobertura de Pruebas y DevOps (`#117`, `#119`)
- **`#117` (Testing & Guards)**: Reactivado `actions-enhanced.test.ts`, añadida verificación real de migraciones/triggers SQL en `triggers-integrity.test.ts`, ampliado `tenant-prisma-guard.test.ts` a `src/app/dashboard` + paridad `TENANTED_MODELS` contra `schema.prisma`, definidos umbrales de cobertura en `vitest.config.ts` y agregadas pruebas para secuencias atómicas, guardas de borrado y `/api/cron/maintenance`.
- **`#119` (DevOps & Mantenimiento)**: Endurecidos `vercel-deploy.yml` (sin caché de `node_modules`, concurrencia y timeout) y `neon-cleanup.yml`, habilitado `@next/bundle-analyzer` opt-in (`npm run analyze`) y creado endpoint autenticado `/api/cron/maintenance` junto con el workflow semanal `cron-maintenance.yml`.

---

## [Sprint 2026-12-08] - Ola 4 (UX, Reportes, Accesibilidad WCAG AA, RBAC y Paginación) + `#75`

### ✨ Mejoras Funcionales, UX y Navegación
- **`#75` (Flujo `WAITING_APPROVAL`)**: Añadido soporte explícito para `WAITING_APPROVAL` (`Esperando Aprobación`) con acciones de aprobación/cancelación y sincronización `router.refresh()` en `TicketWorkflowActions.tsx`.
- **`#107` (Sincronización de estado cliente)**: Eliminado estado congelado tras `router.refresh()` y paginación en `NotificationList.tsx` y `ReturnsClient.tsx`.
- **`#109` (Accesibilidad de rutas ocultas y `AddAvailabilityDialog`)**: Enlazados Cambiar Contraseña (desde `TopNav` y `Configuración`), SLA y Auditoría (desde `Configuración` y `Sidebar`), y Disponibilidad por técnico desde `TechnicianCard`; corregido bug de re-cierre inmediato en `AddAvailabilityDialog.tsx`.
- **`#110` (Campos completos en Repuestos y Usuarios)**: Habilitada creación/edición end-to-end de `category`, `location` y `minStock` en Repuestos (Zod, Server Actions, Use Cases y formularios) y `firstName`/`lastName` con política `PASSWORD_POLICY` en `EditUserForm.tsx`.
- **`#79`, `#80`, `#83`, `#84` (Reportes y Dev DX)**: Normalizado rango de fechas a fin de día (`23:59:59.999Z`) y cálculo real de `lowStockParts` y `totalStockValue` en `GetReportDataUseCase.ts`; añadida exportación CSV en `/dashboard/reports`, foco accesible `:focus-visible` en `reports.module.css` y `devIndicators: false` en `next.config.base.ts`.

### ♿ Accesibilidad (WCAG AA), RBAC y Consistencia Visual
- **`#111` (Paginación y `ExportButton`)**: Acotadas consultas `.findMany()` en Usuarios (`take: 200`), Notas de Crédito (`take: 200`) y Ausencias de Técnicos (`take: 100`); convertido `ExportButton` a menú desplegable operable por clic y teclado (`aria-expanded`, `role="menu"`, `Escape`).
- **`#112` (A11y remanente)**: Creado componente accesible `<ConfirmDialog>` reemplazando `window.confirm()`/`window.prompt()` en Cotizaciones y Devoluciones; añadida navegación por teclado y roles `combobox`/`listbox`/`option` en `GlobalSearch.tsx`, y checklist accesible `PASSWORD_POLICY` en `/reset-password`.
- **`#113` (RBAC en Sidebar y limpieza UI)**: Completado filtrado RBAC en todos los bloques del `Sidebar.tsx`, traducidas etiquetas de estado y métodos de pago al español (`WorkloadDashboard`, `TechnicianCard`, `InvoiceDetailClient`, `availability/page.tsx`) y eliminadas clases Tailwind huérfanas (`PartEditForm`, `EditUserForm`, `customers/[id]/page.tsx`).

---

## [Sprint 2026-12-05] - Corrección de Bugs QA/E2E (`BUG-01` a `BUG-09`) y Activación de Suite Playwright

### 🐛 Correcciones Funcionales, Seguridad RBAC y UX Detectadas por E2E
- **`BUG-01` (Caja Registradora — Serialización `Decimal` y estado inmediato)**: Serializados todos los retornos Prisma (`serializeDecimal`) en `src/lib/cash-register-actions.ts` y sincronizado el estado local de `CashRegisterClient.tsx` (`setOpenRegister` + `useEffect`) al abrir, cerrar o registrar movimientos sin recarga manual.
- **`BUG-03` (Cierre de sesión)**: Actualizado `signOut({ redirectTo: '/login' })` en `src/app/dashboard/layout.tsx` para redirigir de forma determinista a `/login`.
- **`BUG-05` (Búsqueda pública de tickets)**: Extendido `PrismaTicketRepository.findPublicByIdOrNumber` para soportar número de ticket (`SAT-2026-00001`), prefijo UUID de 8 caracteres hexadecimales (rango B-tree UUID-safe `gte`/`lte`) y UUID/token completo, manteniendo allowlist estricta y `PUBLIC_TICKET_SELECT` sin PII.
- **`BUG-06` (Crash RBAC en `/dashboard/reports`)**: Alineado `getReportData()` en `src/lib/report-actions.ts` con `hasPermission(role, 'canViewReports')` para que `MANAGER` y `VIEWER` carguen reportes sin caer en Error Boundary mientras `TECHNICIAN` sigue bloqueado.
- **`BUG-07` (QR en impresión Media Carta)**: Integrada generación dinámica de código QR de seguimiento (`/tickets/status/[id]`) en `PrintHalfLetterClient.tsx` y `print-half-letter.module.css`, equiparando la funcionalidad con `Ticket80mm`.
- **`BUG-08` (Hidratación en timestamps de Caja)**: Reemplazado `toLocaleTimeString()` sin configuración por `Intl.DateTimeFormat('es-GT', { timeZone: 'America/Guatemala', hour12: false })` en `<time dateTime={...}>` dentro de `CashRegisterClient.tsx`, eliminando el hydration mismatch de React (#418).
- **`BUG-09` (Brecha RBAC en Configuración del Negocio)**: Añadida validación `canManageTenantSettings` tanto en `src/app/dashboard/settings/business/page.tsx` (vista accesible de Acceso Denegado) como en la Server Action `updateTenantSettings()` (`src/lib/tenant-settings-actions.ts`).

### 🧪 Pruebas
- Habilitados los 7 casos `test.fixme` en la suite E2E de Playwright (`login.spec.ts`, `public-ticket-status.spec.ts`, `multi-tenant-rbac.spec.ts`, `pos-cash-register.spec.ts`, `documents-exports-audit.spec.ts`).
- Añadidas pruebas unitarias en `prisma-ticket.repository.test.ts` y `tenant-settings-actions.test.ts`, y actualizadas `report-actions.test.ts`, `cash-register-actions.test.ts` y `TicketSearchClient.test.tsx`.

---

## [Sprint 2026-12-04] - Estabilización de Entorno y Auditoría Frontend, UI/UX y Accesibilidad (WCAG 2.1 AA)

### 🔧 Correcciones Críticas de Plataforma y Compilación
- **Auth.js (`MissingSecret`)**: Se implementó `resolveAuthSecret()` en `src/auth.config.ts` con lectura prioritaria de `AUTH_SECRET`/`NEXTAUTH_SECRET` y respaldo efímero criptográfico en memoria (`crypto.randomBytes(32)`) cacheado en `globalThis`, eliminando los HTTP 500 en `/api/auth/session`. Se añadieron pruebas unitarias en `src/auth.config.test.ts`.
- **Encabezados de Embeber (iFrame / Preview)**: Se removió `X-Frame-Options: DENY` y se actualizó CSP `frame-ancestors` en `next.config.base.ts` para permitir la visualización segura en el entorno de preview.
- **Compilación TypeScript Estricta**: Se corrigieron tipados de `tenantId` en `tx.auditLog.create`, accesos con notación de corchetes para variables de entorno (`process.env['NODE_ENV']`), exportación explícita de `TenantDb` y mocks de pruebas en casos de uso de tickets.

### ♿ Correcciones de Auditoría UI/UX y Accesibilidad (`AUD-001` a `AUD-015`)
Ver detalle completo de trazabilidad e issues en `docs/issues/README.md`, `docs/issues/AUDIT_2026-12-04_ISSUES.md` y `docs/ROADMAP_FRONTEND_AUDIT.md`.

#### 🔴 Críticos
- **`AUD-001` (`/forgot-password` y `/reset-password`)**: Corregidas todas las clases inexistentes de `login.module.css` (`cardWrapper`, `card`, `header`, `iconWrapper`, `title`, `subtitle`, `inputContainer`, `successMessage`, `loadingText`), tamaños explícitos y `aria-hidden="true"` en SVGs decorativos y contraste del fallback de `Suspense`.
- **`AUD-002` (Contraste Dark Mode WCAG AA)**: Corregidos contrastes 1:1 en modo oscuro en `src/app/page.module.css` (`.hero`, `.searchInput`, `.bannerCard`, `.footer`, botones primarios/secundarios) y migradas las páginas `src/app/dashboard/admin/audit-logs/page.tsx` y `src/app/dashboard/technicians/[id]/availability/page.tsx` de estilos inline claros hardcodeados a CSS Modules temáticos (`audit-logs.module.css` y `availability.module.css`).
- **`AUD-003` (Teclado en Tablas y Modales POS)**: Convertidos los encabezados ordenables de `DataTable.tsx` en `<button type="button">` nativos con `:focus-visible`, habilitada activación por teclado (`Enter`/`Space`) en filas clicables y migrados ambos modales custom de `SalesHistoryClient.tsx` al componente accesible `<Modal>`.

#### 🟠 Altos
- **`AUD-004` (Landmarks `<main>` y Skip Link)**: Eliminado el `<main>` anidado de `src/app/layout.tsx` y `ticket80mm/page.tsx`; asignado `id="main-content" tabIndex={-1}` a un único `<main>` en `dashboard/layout.tsx` (saltando el `Sidebar`) y en cada ruta pública (`/`, `/login`, `/forgot-password`, `/reset-password`, `/tickets/status`, `/tickets/status/[id]`, `/design-system`, `/~offline`, `not-found`).
- **`AUD-005` (Drawer Móvil de `Sidebar`)**: Añadidos `inert` y `aria-hidden` cuando el drawer está cerrado en móvil, cierre con `Escape` y retorno de foco, `aria-expanded`/`aria-controls`, `aria-current="page"` y margen izquierdo en `TopNav.module.css` para evitar solapamientos.
- **`AUD-006` (`ThemeSwitcher` cortado en navbar superior)**: Añadida prop `placement?: 'up' | 'down'` en `ThemeSwitcher.tsx` (`.dropdownUp` / `.dropdownDown`) con uso de `placement="down"` en `/tickets/status` y retorno de foco al pulsar `Escape`.
- **`AUD-007` (Etiquetas y alertas en formularios)**: Asociados `<label htmlFor>` / `aria-label`, `aria-invalid`, `aria-describedby` y `role="alert"` en `TicketSearchClient.tsx`, `POSClient.tsx` y `SalesHistoryClient.tsx`.
- **`AUD-008` (Overflow en Audit Logs y solapamiento a 320px)**: Envolta tabla de auditoría en contenedor con `overflow-x: auto`, añadido estado vacío y preservación de filtro `action` en paginación; movido `.errorMessage` en `status.module.css` a flujo normal para evitar solapamiento sobre botones demo en viewports de 320px.

#### 🟡 Medios
- **`AUD-009` (Visibilidad RBAC en Sidebar)**: Ocultados enlaces sin permiso en `Sidebar.tsx` (`Reportes` oculto para `TECHNICIAN`; `Plantillas` habilitado para `SUPER_ADMIN`, `ADMIN` y `MANAGER`).
- **`AUD-010` (`NotificationBell`)**: Agregado cierre con `Escape`, restricción de apertura por hover solo a punteros finos `(hover: hover) and (pointer: fine)` para evitar parpadeos táctiles y manejo `try/catch` con toast de error al marcar notificaciones como leídas.
- **`AUD-011` (Menú móvil en Landing)**: Creado `src/components/home/LandingHeader.tsx` con drawer móvil accesible (`aria-expanded`, `aria-controls`, `Escape`) mostrando los enlaces de sección y ambos CTAs en pantallas `< 900px`.
- **`AUD-012` (Modo Alto Contraste y `id` de Modal)**: Reemplazado `outline: none` por `outline: 2px solid transparent; outline-offset: 2px;` en controles de formulario y actualizado `Modal.tsx` para generar `titleId` únicos vía `useId()`.
- **`AUD-013` (Rendimiento LCP y `position: fixed` en Dashboard)**: Removida la animación `fadeInUp` con `transform` de `.mainContent` en `src/app/dashboard/dashboard.module.css`.

#### 🔵 Bajos
- **`AUD-014` (Tokens, Keyframes y Marca)**: Definido `--color-text-muted` en `:root`, `[data-theme="dark"]` y `[data-theme="dark-colorblind"]` en `globals.css`; renombrados keyframes duplicados `pulse` a `blobPulse`/`iconPulse` en `login.module.css`; unificada la marca visible a `FIX Workshop` en `Sidebar.tsx` y `TicketSearchClient.tsx`.
- **`AUD-015` (Feedback vacío y `aria-label` descriptivos)**: Añadido mensaje de validación accesible al enviar búsqueda vacía en `/tickets/status` y etiquetas `aria-label` únicas por notificación en `NotificationBell.tsx`.

---

## [Sprint 2026-02-01] - Flujo de Trabajo Avanzado y Disponibilidad de Técnicos

### ✨ Nuevas Funcionalidades

#### 1. Sistema de Flujo de Trabajo de Tickets (Fase 2) 🔄
**Descripción**: Reemplazo de los controles básicos de estado por un flujo de trabajo guiado y seguro.

**Implementación**:
- Panel de acciones contextual (`TicketWorkflowActions`): Los botones cambian dinámicamente según el estado del ticket.
- Diálogos de confirmación para acciones críticas:
  - **Cancelar Ticket**: Requiere motivo obligatorio y advierte sobre restauración de inventario.
  - **Resolver Ticket**: Exige informe final de trabajo.
  - **Pausar por Repuestos**: Permite detener el SLA indicando qué falta.
  - **Asignar Técnico**: Interfaz mejorada para administradores.
- Auditoría mejorada: Las notas ingresadas en los diálogos se guardan automáticamente en la bitácora.

#### 2. Gestión de Disponibilidad de Técnicos 📅
**Descripción**: Control de ausencias y bloqueo automático de asignaciones.

**Implementación**:
- **Nueva Ruta**: `/dashboard/technicians/[id]/availability`
- **Funcionalidades**:
  - Registro de ausencias (Vacaciones, Enfermedad, Permiso, Capacitación).
  - Visualización de historial con indicadores de estado (Activo/Pasado).
  - **Lógica de Bloqueo**: El sistema impide asignar tickets a técnicos con ausencias activas.
  - **Actualización Automática**: El estado del usuario cambia en tiempo real si la ausencia inicia hoy.

#### 3. Componentes UI Reutilizables 🎨
- **Modal**: Nuevo componente de diálogo accesible con animaciones y backdrop blur.
- **Button**: Nueva variante `warning` para acciones de pausa/espera.

### 🛠 Mejoras Técnicas
- **Validación Zod**: Esquemas estrictos para rangos de fechas (`endDate >= startDate`).
- **Tests Unitarios**: Cobertura completa para lógica de creación y validación de ausencias (`src/lib/technician-actions.test.ts`).
- **Seguridad**: Validación de roles (solo Admin puede gestionar disponibilidad de otros).

---

## [Sprint 2025-12-10] - Sistema de Inventario y Migración a Neon

### ✨ Nuevas Funcionalidades

#### 1. Sistema de Inventario de Repuestos 🔧
**Descripción**: Sistema completo de gestión de inventario con control de stock y asignación a tickets.

**Implementación**:
- Server actions para CRUD completo de repuestos
- Páginas de listado, creación y edición de repuestos
- Componente de gestión de repuestos en tickets
- Control automático de stock con transacciones Prisma

**Características**:

##### Gestión de Repuestos
- **Ruta**: `/dashboard/parts`
- **Funcionalidades**:
  - Listado completo de repuestos con información detallada
  - Métricas de inventario (total de items, valor total, alertas de stock bajo)
  - Visualización de: nombre, SKU, cantidad, costo, precio, margen, uso
  - Indicadores visuales de stock bajo (≤5 unidades)
  - Botón para crear nuevos repuestos

##### Crear Repuesto
- **Ruta**: `/dashboard/parts/create`
- **Campos**:
  - Nombre del repuesto (requerido)
  - SKU/Código (opcional)
  - Cantidad inicial (requerido)
  - Costo en USD (requerido)
  - Precio de venta en USD (requerido)
- **Validaciones**:
  - Valores numéricos positivos
  - Formato decimal para precios
  - Aislamiento multi-tenant automático

##### Editar Repuesto
- **Ruta**: `/dashboard/parts/[id]/edit`
- **Funcionalidades**:
  - Formulario de edición con valores pre-cargados
  - Visualización de margen de ganancia
  - Cálculo de valor total en stock
  - Zona de peligro para eliminación (solo admins)
  - Protección contra eliminación si tiene registros de uso
- **Sidebar informativo**:
  - Tenant asociado
  - Margen de ganancia calculado automáticamente
  - Valor total del inventario

##### Asignación a Tickets
- **Componente**: `PartsSection` en detalle de ticket
- **Funcionalidades**:
  - Formulario para agregar repuestos al ticket
  - Selector de repuestos con información de stock
  - Validación de cantidad disponible
  - Control de cantidad máxima según stock
  - Tabla de repuestos utilizados con:
    - Nombre y SKU del repuesto
    - Cantidad utilizada
    - Costo unitario y precio unitario
    - Subtotal calculado
  - Cálculos automáticos:
    - Costo total de repuestos
    - Precio total para el cliente
    - Margen de ganancia ($ y %)
  - Opción para eliminar repuestos del ticket
  - Restauración automática de stock al eliminar

**Server Actions Implementadas**:
```typescript
// En src/lib/actions.ts
- createPart()        // Crear nuevo repuesto
- updatePart()        // Actualizar repuesto existente
- deletePart()        // Eliminar repuesto (con validación de uso)
- addPartToTicket()   // Asignar repuesto a ticket (con transacción)
- removePartFromTicket() // Quitar repuesto de ticket (restaura stock)
```

**Seguridad y Validaciones**:
- ✅ Aislamiento multi-tenant en todas las operaciones
- ✅ Validación de stock antes de asignar
- ✅ Transacciones atómicas para actualización de stock
- ✅ Protección contra eliminación de repuestos en uso
- ✅ Validación de permisos (admins para eliminar)
- ✅ Verificación de existencia de repuestos y tickets

**Archivos Creados**:
```
src/app/dashboard/parts/
├── page.tsx                         # Listado de repuestos
├── create/
│   └── page.tsx                     # Formulario de creación
└── [id]/
    └── edit/
        ├── page.tsx                 # Servidor de edición
        └── PartEditForm.tsx         # Formulario cliente de edición

src/app/dashboard/tickets/[id]/
└── PartsSection.tsx                 # Componente de gestión en tickets
```

**Archivos Modificados**:
- `src/lib/actions.ts` - Agregadas 5 server actions para repuestos (+290 líneas)
- `src/app/dashboard/tickets/[id]/page.tsx` - Agregada query de partsUsed y availableParts
- `src/app/dashboard/tickets/[id]/TicketDetailView.tsx` - Integrado PartsSection component

---

#### 2. Migración a Base de Datos Neon 🚀
**Descripción**: Migración completa de la base de datos local a Neon PostgreSQL en la nube.

**Implementación**:
- Configuración de conexión a Neon PostgreSQL
- Sincronización del esquema con Prisma
- Seed de datos iniciales
- Actualización de variables de entorno

**Proceso de Migración**:
1. Configuración de DATABASE_URL con credenciales de Neon
2. Ejecución de `prisma db push` para sincronizar esquema
3. Ejecución de `prisma db seed` para poblar datos iniciales
4. Actualización de `.env` para usar Neon por defecto
5. Verificación de funcionamiento del servidor

**Datos Seeded**:
- 1 Tenant (ElectroFix Workshop)
- 4 Usuarios (1 admin, 2 técnicos, 1 recepcionista)
- 4 Clientes de ejemplo
- 5 Repuestos de ejemplo
- 5 Tickets de ejemplo
- Registros de uso de repuestos
- Logs de auditoría

**Credenciales de Acceso**:
```
Admin: admin@electrofix.com / password123
Técnico 1: tech1@electrofix.com / password123
Técnico 2: tech2@electrofix.com / password123
Recepcionista: recep@electrofix.com / password123
```

**Configuración**:
```env
# Conexión DIRECTA (para migraciones)
DATABASE_URL="postgresql://neondb_owner:npg_l3O0mWGqFBCY@ep-gentle-hill-adon7ba3.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require"

# Conexión POOLED (para producción - opcional)
# DATABASE_URL="postgresql://neondb_owner:npg_l3O0mWGqFBCY@ep-gentle-hill-adon7ba3-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require"
```

**Beneficios**:
- ✅ Base de datos en la nube (no requiere Docker local)
- ✅ Mayor disponibilidad y confiabilidad
- ✅ Escalabilidad automática
- ✅ Backups automáticos
- ✅ Acceso desde cualquier ubicación
- ✅ Compatible con despliegue en Vercel

**Archivos Modificados**:
- `.env` - Actualizada DATABASE_URL para usar Neon
- `.env.neon` - Mantiene configuraciones de Neon

---

### 📚 Documentación

**Archivos Actualizados**:
- `ROADMAP.md` - Marcada Etapa 3 de Feature 2 como COMPLETADA
  - Inventario de Repuestos completado
  - Agregada sección de migración a Neon
- `CHANGELOG.md` - Nuevo sprint documentado con todas las características

---

### 🔧 Mejoras Técnicas

#### Transacciones Prisma
Implementación de transacciones atómicas para garantizar consistencia:
```typescript
await prisma.$transaction([
    prisma.partUsage.create({ ... }),
    prisma.part.update({
        data: { quantity: part.quantity - quantity }
    })
]);
```

#### Validaciones de Negocio
- Verificación de stock disponible antes de asignar
- Prevención de números negativos en cantidades
- Cálculo automático de márgenes y totales
- Validación de permisos por rol

#### Optimizaciones
- Queries con includes optimizados
- Ordenamiento en base de datos
- Filtrado de repuestos por stock disponible

---

### 🎯 Próximos Pasos Sugeridos

#### Alta Prioridad
1. **Notificaciones por Email**
   - Configurar servicio de email (SMTP/Nodemailer)
   - Templates de email profesionales
   - Notificaciones automáticas al cambiar estado
   - Envío de PDFs por email

2. **Mejoras en Inventario**
   - Historial de movimientos de stock
   - Reportes de uso de repuestos
   - Alertas automáticas de stock bajo
   - Importación/Exportación de catálogo

#### Media Prioridad
3. **Integración WhatsApp**
   - API de WhatsApp Business
   - Notificaciones push
   - Aprobación de presupuestos vía WhatsApp

4. **Dashboard de Finanzas**
   - Módulo de caja
   - Reportes de ganancias
   - Gráficos de ingresos/egresos

---

### 📊 Estadísticas del Sprint

**Tiempo de Implementación**: ~3 horas
**Archivos Creados**: 6
**Archivos Modificados**: 4
**Líneas de Código**: ~850
**Server Actions Nuevas**: 5

**Funcionalidades Completadas**:
- ✅ CRUD completo de repuestos
- ✅ Control de stock con transacciones
- ✅ Asignación de repuestos a tickets
- ✅ Cálculo automático de costos y márgenes
- ✅ Migración a Neon PostgreSQL
- ✅ Seed de datos completo

---

### 🐛 Problemas Conocidos

Ninguno reportado hasta el momento.

---

### 💡 Notas de Desarrollo

#### Lecciones Aprendidas
1. **Transacciones Prisma** son esenciales para operaciones que afectan múltiples tablas
2. **Neon PostgreSQL** ofrece una excelente alternativa a bases de datos locales
3. **Validaciones en cliente y servidor** proporcionan mejor UX y seguridad
4. **Cálculos automáticos** mejoran la precisión y reducen errores humanos

#### Decisiones de Diseño
1. **Stock mínimo de 5**: Umbral para alertas de stock bajo
2. **Transacciones atómicas**: Garantizan consistencia de stock
3. **Protección de eliminación**: No se pueden eliminar repuestos en uso
4. **Cálculo de margen**: Mostrado en % y valor absoluto para mejor comprensión

---

---

## [Sprint 2025-12-09] - Sistema de PDFs y Mejoras de Búsqueda

### ✨ Nuevas Funcionalidades

#### 1. Sistema de Generación de PDFs 📄
**Descripción**: Sistema completo de generación de documentos PDF profesionales para tickets.

**Implementación**:
- Instalación de `@react-pdf/renderer` para generación de PDFs
- Creación de templates profesionales con diseño personalizado
- API routes seguros con autenticación y validación de permisos
- Integración en la UI con botones de descarga

**Características**:

##### Orden de Ingreso (Work Order)
- **Ruta**: `/api/tickets/[id]/pdf/work-order`
- **Disponibilidad**: Todos los tickets (cualquier estado)
- **Contenido**:
  - Encabezado con nombre del taller y número de orden
  - Datos completos del cliente (nombre, teléfono, email, dirección)
  - Información del equipo (dispositivo, prioridad, estado)
  - Técnico asignado
  - Falla reportada (descripción completa)
  - Condiciones del servicio (4 puntos clave)
  - Sección de firmas de conformidad (cliente y técnico)
  - Footer con información del sistema
- **Diseño**: Paleta azul profesional (#2563eb)
- **Formato**: A4, optimizado para impresión

##### Comprobante de Entrega (Delivery Receipt)
- **Ruta**: `/api/tickets/[id]/pdf/delivery-receipt`
- **Disponibilidad**: Solo tickets con estado RESOLVED o CLOSED
- **Contenido**:
  - Encabezado con badge de "Reparación Completada"
  - Resumen destacado (tiempo de reparación, estado final, técnico)
  - Datos del cliente
  - Información del equipo y fechas
  - Problema reportado inicial
  - Trabajo realizado (hasta 5 notas más recientes de la bitácora)
  - Condiciones de entrega y garantía (4 puntos)
  - Sección de firmas de conformidad
  - Mensaje de agradecimiento
- **Diseño**: Paleta verde de éxito (#10b981)
- **Formato**: A4, optimizado para impresión

**Seguridad**:
- ✅ Autenticación requerida (NextAuth)
- ✅ Validación de permisos multi-tenant
- ✅ Super admin puede acceder a todos los tickets
- ✅ Usuarios regulares solo ven tickets de su tenant
- ✅ Validación de estado para comprobante de entrega

**UI/UX**:
- Botones integrados en la página de detalle del ticket
- Sección "Documentos" en la columna derecha
- Botón de orden de ingreso siempre visible
- Botón de comprobante solo visible cuando el ticket está completado
- Descarga/apertura en nueva pestaña
- Iconos intuitivos (📄 para orden, ✓ para comprobante)

**Archivos Creados**:
```
src/components/pdf/
├── WorkOrderPDF.tsx              # Template de orden de ingreso
└── DeliveryReceiptPDF.tsx        # Template de comprobante de entrega

src/app/api/tickets/[id]/pdf/
├── work-order/route.ts           # API para orden de ingreso
└── delivery-receipt/route.ts     # API para comprobante de entrega
```

**Archivos Modificados**:
- `src/app/dashboard/tickets/[id]/TicketDetailView.tsx` - Agregados botones de descarga
- `package.json` - Agregada dependencia @react-pdf/renderer

---

#### 2. Sistema de Comentarios/Notas ✅
**Estado**: Ya estaba implementado, verificado y documentado.

**Características**:
- Modelo `TicketNote` en base de datos
- Server actions para agregar y eliminar notas
- UI completa en página de detalle del ticket
- Permisos: solo autor o admin pueden eliminar
- Ordenamiento cronológico (más recientes primero)
- Actualización automática del ticket al agregar nota

---

#### 3. Buscador Global de Tickets ✅
**Estado**: Ya estaba implementado, verificado y documentado.

**Características**:
- Búsqueda por ID de ticket (completo o parcial)
- Búsqueda por título del ticket
- Búsqueda por nombre del cliente
- Filtros avanzados:
  - Estado (OPEN, IN_PROGRESS, etc.)
  - Prioridad (LOW, MEDIUM, HIGH, URGENT)
  - Asignado a (por email del técnico)
- Debouncing para mejor rendimiento
- Indicador de resultados encontrados
- Botón de limpiar filtros

---

### 📚 Documentación

**Archivos Creados**:
- `PDF_IMPLEMENTATION.md` - Documentación completa del sistema de PDFs
  - Descripción de características
  - Estructura de archivos
  - Guía de uso
  - Troubleshooting
  - Próximas mejoras sugeridas

**Archivos Actualizados**:
- `ROADMAP.md` - Actualizado Feature 2 como EN PROGRESO
  - Marcada Etapa 1 como COMPLETADA
  - Actualizadas tareas prioritarias
  - Agregada sección de tareas completadas recientemente

---

### 🔧 Mejoras Técnicas

#### Instalaciones
```bash
npm install @react-pdf/renderer
```

#### Configuración
- Configuradas rutas API con manejo de errores
- Implementado streaming de PDFs para mejor rendimiento
- Validación de estados de tickets

---

### 🎯 Próximos Pasos Sugeridos

#### Alta Prioridad
1. **Mejoras en Dashboard**
   - Gráficos de tickets por estado
   - Métricas de productividad por técnico
   - Widget de tickets urgentes
   - Filtros por rango de fechas

2. **Notificaciones por Email**
   - Configurar servicio de email (SMTP/Nodemailer)
   - Templates de email profesionales
   - Notificaciones automáticas al cambiar estado
   - Opción de enviar PDFs por email adjunto

#### Media Prioridad
3. **Inventario de Repuestos**
   - CRUD completo de repuestos
   - Asignación de repuestos a tickets
   - Control de stock
   - Alertas de stock bajo
   - Cálculo automático de costos

4. **Mejoras en PDFs**
   - Logo del taller en header
   - Código QR con ID del ticket
   - Incluir repuestos en comprobante
   - Mostrar costos y total
   - Preview del PDF antes de descargar

#### Baja Prioridad
5. **Integraciones**
   - WhatsApp API para notificaciones
   - Sistema de aprobación de presupuestos
   - Firma digital en PDFs

---

### 📊 Estadísticas del Sprint

**Tiempo de Implementación**: ~2 horas
**Archivos Creados**: 4
**Archivos Modificados**: 3
**Líneas de Código**: ~800
**Documentación**: 2 archivos nuevos, 1 actualizado

**Funcionalidades Completadas**:
- ✅ Sistema de Generación de PDFs (2 tipos)
- ✅ Verificación de Sistema de Comentarios
- ✅ Verificación de Buscador Global
- ✅ Documentación completa

---

### 🐛 Problemas Conocidos

Ninguno reportado hasta el momento.

---

### 💡 Notas de Desarrollo

#### Lecciones Aprendidas
1. **@react-pdf/renderer** es una excelente librería para generar PDFs desde React
2. El uso de streams mejora el rendimiento al enviar PDFs grandes
3. La validación de permisos en cada endpoint es crucial para seguridad
4. Los PDFs deben optimizarse para impresión (tamaño A4, márgenes adecuados)

#### Decisiones de Diseño
1. **Colores diferenciados**: Azul para orden de ingreso, Verde para comprobante
2. **Botones condicionales**: Comprobante solo visible para tickets completados
3. **Apertura en nueva pestaña**: Mejor UX que descarga forzada
4. **Límite de notas**: Solo 5 notas más recientes en comprobante para evitar PDFs muy largos

---

### 🎨 Diseño y UX

#### Mejoras Visuales
- Botones con iconos para mejor identificación
- Colores consistentes con el estado del ticket
- Diseño responsive en la sección de documentos
- PDFs con diseño profesional y limpio

#### Accesibilidad
- Botones con texto descriptivo
- Colores con contraste adecuado
- Estructura semántica en PDFs

---

## Versiones Anteriores

### [Sprint Anterior] - Feature 1: Gestión Core de Taller (MVP)
- ✅ Configuración del proyecto
- ✅ Base de datos y Prisma ORM
- ✅ Autenticación con NextAuth v5
- ✅ Multi-tenancy
- ✅ Roles y permisos
- ✅ Módulos de usuarios, clientes y tickets
- ✅ Dashboard principal
- ✅ Portal público de consulta
- ✅ Mejoras de UI/UX

Ver `ROADMAP.md` para detalles completos.
