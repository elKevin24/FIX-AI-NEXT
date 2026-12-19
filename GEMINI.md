# GEMINI.md - Contexto del Proyecto para Asistente AI

Este archivo sirve como contexto principal para entender la arquitectura, convenciones, estado actual y flujos de trabajo del proyecto **Multi-Tenant Workshop Management System**.

## 1. Identidad del Proyecto

*   **Nombre:** Multi-Tenant Workshop Management System (FIX-AI-NEXT)
*   **Descripción:** Sistema de gestión para talleres de electrónica con soporte multi-inquilino (multi-tenancy) y plantillas de servicio.
*   **Estado:** **Fase 2.5 Completada** (Plantillas de Servicio). En proceso de consolidación y pruebas.
*   **Stack Tecnológico:**
    *   **Framework:** Next.js 16.5.x (App Router, Turbopack)
    *   **UI Library:** React 19.3.x
    *   **Lenguaje:** TypeScript 5.x
    *   **Base de Datos:** PostgreSQL 14+ (Neon / pg) con RLS fail-closed y secuencias atómicas
    *   **ORM:** Prisma 7.10.x (adapters `@prisma/adapter-neon` y `@prisma/adapter-pg`)
    *   **Autenticación:** NextAuth.js v5.0.0-beta.32
    *   **Validación:** Zod 4.x (Estándar obligatorio para Server Actions)
    *   **Estilos:** CSS Modules (Vanilla CSS con variables)
    *   **Email:** @react-email/components (Templates), Nodemailer/SMTP (Delivery)
    *   **Observabilidad / Infra:** Sentry, Upstash Redis/Ratelimit, Vercel Blob, Serwist (PWA)

## 2. Arquitectura y Seguridad

### Multi-Tenancy (Crítico)
*   **Estrategia:** Shared Database, Shared Schema.
*   **Aislamiento:** Lógico mediante columna `tenantId` en todas las tablas principales.
*   **Implementación Obligatoria:**
    *   **Lectura/Escritura:** Usar **SIEMPRE** `getTenantPrisma(tenantId)` (`src/lib/tenant-prisma.ts`). Esto inyecta automáticamente el filtro `where: { tenantId }`.
    *   **Prohibido:** Usar `prisma.model.find...` directamente en lógica de negocio de usuarios normales. Solo permitido para Super Admin o tareas de sistema globales.

### Seguridad y Validación
*   **Zod Schemas:** Todas las *Server Actions* que reciben input del usuario (FormData) deben validarse usando esquemas Zod definidos en `src/lib/schemas.ts`.
*   **Patrón de Actions:**
    1.  Autenticación (`auth()`).
    2.  Validación de Tenant (`session.user.tenantId`).
    3.  Validación de Input (`Schema.safeParse(formData)`).
    4.  Operación BD con `getTenantPrisma`.
*   **RBAC:** Verificar `session.user.role` para acciones sensibles (ADMIN, TECHNICIAN, RECEPTIONIST).

### Estructura de Directorios Clave
*   `prisma/`: Schema de BD, migraciones.
*   `src/app/`: App Router (`(app)/dashboard/`, `(marketing)/`, `api/`).
*   `src/contexts/`: Contextos React unificados (`LocaleContext`, `ThemeContext`, `ToastContext`).
*   `src/use-cases/`: Casos de uso por dominio (Clean Architecture).
*   `src/lib/`:
    *   `actions/`: Server Actions unificadas (Auth, Clientes, Tickets, Partes, POS, Facturación, Cotizaciones, Notas de Crédito, Plantillas, Usuarios, Configuración, Auditoría, Reportes).
    *   `actions.ts`: Barrel de compatibilidad para actions base.
    *   `repositories/`: Interfaces e implementaciones Prisma tipadas estrictamente sin `any` (14 pares).
    *   `schemas.ts`: Definiciones Zod.
    *   `tenant-prisma.ts`: Cliente Prisma aislado con RLS físico vía `AsyncLocalStorage`.

## 3. Estado del Desarrollo (Roadmap)

### ✅ Completado
*   **Core:** Autenticación, Multi-tenancy, CRUD básico.
*   **Tickets V1:** Creación, edición, estados, notas.
*   **Seguridad y Vulnerabilidades:** 
    *   Hardening de `actions.ts` e implementación masiva de Zod.
    *   Remediación completa de alertas de seguridad Dependabot (0 alertas críticas/altas pendientes).
    *   Saneamiento de CodeQL (eliminación de `insecure-randomness`, `log-injection` y dead code).
*   **Feature 2.5 (Plantillas de Servicio):**
    *   Schema `ServiceTemplate`, `TemplateDefaultPart`.
    *   CRUD de plantillas con UI dedicada.
    *   Creación de tickets desde plantillas con consumo atómico de inventario.
    *   Gestor de partes por defecto en plantillas.
*   **Optimización UI/UX (Ley de Miller & Accesibilidad WCAG AA):**
    *   Rediseño del Sidebar agrupando los 15 ítems en 4 bloques cognitivos (General, Operaciones, Ventas & POS, Administración) de 3 a 5 ítems cada uno.
    *   Agrupamiento cognitivo en filtros masivos (`TicketSearchFilters`, `PartSearchFilters`) en bloques estructurados (Búsqueda, Asignación, Temporalidad y Almacén).
    *   Optimización del contraste de color en `.btn-glass` (relación >4.5:1).
    *   Protección y aislamiento de demo en `TicketStatusPage` (`src/app/tickets/status/page.tsx`).

*   **Notificaciones Automatizadas:** Correos integrados con `@react-email` en Server Actions.
*   **Pruebas Formales (Testing):** Cobertura con Vitest (615 pruebas en 74 suites) incluyendo componentes, RBAC, POS, Use Cases y acciones críticas.
*   **Reportes Avanzados:** Agrupaciones y métricas en dashboard con `recharts`.
*   **Punto de Venta (POS):** Control de caja e inventario atómico integrado.
*   **Rol SUPER_ADMIN Singleton:** Restricción física en BD y blindaje RBAC jerárquico Nivel 5.
*   **Squash de Migraciones Baseline v2.0:** Consolidación de 27 migraciones acumuladas en una única migración baseline limpia (`prisma/migrations/0_init/migration.sql`), con preservación histórica en `prisma/migrations_archive/` y script de sincronización `npm run db:baseline-sync`.

### 🚧 En Progreso / Pendiente
1.  **Refactorización SOLID (Clean Architecture):** Continuar extendiendo el Patrón de Repositorios para los módulos secundarios restantes post-v2.0.

## 4. Convenciones de Desarrollo

### Estilo de Código
*   **TypeScript:** Estricto. No usar `any`.
*   **Server Components:** Preferidos por defecto.
*   **Client Components:** Solo para interactividad (`'use client'`).
*   **Formularios:** Usar `FormData` en Server Actions, parseado y validado con Zod.

### Base de Datos
*   Si modificas `schema.prisma`:
    1.  `npx prisma generate`
    2.  `npm run db:migrate` (local) o `npm run neon:migrate` (prod).

## 5. Comandos Útiles
*   `npm run dev`: Servidor de desarrollo.
*   `npm run build`: Verificar compilación (TypeScript/Next.js).
*   `npm run lint`: Linter.
*   `npx prisma studio`: Explorador de BD.

---
**Nota para el Agente:** Al implementar nuevas funciones, prioriza la seguridad: usa siempre `getTenantPrisma` y crea el esquema Zod correspondiente en `src/lib/schemas.ts` antes de escribir la lógica.
