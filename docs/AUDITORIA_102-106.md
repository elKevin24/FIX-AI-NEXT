# Auditoría técnica — Issues #102, #103, #104, #105, #106

**Fecha:** 2026-12-07
**Rama auditada:** `master` (`52b76c3`) + working tree (112 archivos Ola 2)
**Fuente de los fixes:** checkpoint de Cline `98068a2` (`refs/cline/checkpoints/session_1796615533742_8rtz0/11`)
**Estado global:** ❌ **Ningún fix está en `master` ni en el working tree.** Solo existen dentro del checkpoint.

> Para comprobarlo:
> ```bash
> git show --stat 98068a2
> git diff 98068a2 -- src/components/ui/Modal.tsx src/app/dashboard/profile/change-password/ChangePasswordForm.tsx
> ```
> Si el checkpoint no se aplica, al probar la app los 5 issues se reproducen igual.

---

## Resumen ejecutivo

| Issue | Fix en working tree | Fix en checkpoint | Veredicto | Acción |
|---|---|---|---|---|
| #102 | ❌ | Parcial | ❌ 404 persiste en "Ver" cliente | Corregir CustomersClient |
| #103 | ❌ | Sí | ✅ Correcto (sin test) | Añadir test de regresión |
| #104 | ❌ | No compila | ❌ Bucle persiste y rompe build | Reescribir con `unstable_update` |
| #105 | ❌ | Parcial / inseguro | ❌ No funciona | Rehacer búsqueda y aprobación |
| #106 | ❌ | Sí | ✅ Correcto | Añadir test |

**No hacer merge del checkpoint completo.** Está basado en `52b76c3` y el working tree tiene 112 archivos modificados de la Ola 2; un merge pisaría ese trabajo. Aplicar hunks selectivos.

---

## #102 — Enlaces Editar 404 + patrón `<Link><Button>`

### Lo que sí quedó bien (checkpoint)
- `src/app/dashboard/parts/PartsClient.tsx`
  - Antes: `<Link href={\`/dashboard/parts/${id}\`}><Button>Editar</Button></Link>`
  - Ahora: `<Button as={Link} href={\`/dashboard/parts/${id}/edit\`}>Editar</Button>`
  - La ruta `src/app/dashboard/parts/[id]/edit/page.tsx` existe. ✅
- `src/app/dashboard/users/UsersClient.tsx`
  - Ahora apunta a `/dashboard/users/${id}/edit`.
  - La ruta `src/app/dashboard/users/[id]/edit/page.tsx` existe. ✅

### Lo que sigue roto
- `src/app/dashboard/customers/CustomersClient.tsx` (botón **Ver**):
  ```tsx
  <Button as={Link} href={`/dashboard/customers/${row.original.id}`}>Ver</Button>
  ```
  **No existe** `src/app/dashboard/customers/[id]/page.tsx` (solo `[id]/edit/page.tsx`). Sigue devolviendo 404.
- El resumen `GITHUB_FIXES_SUMMARY.md` afirma que se creó `src/app/dashboard/customers/[id]/page.tsx`, pero **no existe ni en el checkpoint**.
- El mismo resumen cita `src/app/components/tickets/TicketStatusCard.tsx`; la ruta real es `src/components/tickets/TicketStatusCard.tsx`.

### Corrección requerida
1. Crear `src/app/dashboard/customers/[id]/page.tsx` (detalle de cliente) **o** cambiar el botón "Ver" a `/dashboard/customers/${id}/edit`.
2. Verificar que `canEdit`/`canDelete` se mantienen.
3. Test: render de `CustomersClient`/`PartsClient`/`UsersClient` verificando `href` correctos.

---

## #103 — Robo de foco en `<Modal>` y cierre con Espacio

### Estado: ✅ el bug principal quedó corregido en el checkpoint
`src/components/ui/Modal.tsx`:
- Se agregó `onCloseRef` y el efecto pasó de `[isOpen, onClose]` a `[isOpen]`. Esto elimina el re-montaje del efecto en cada render (la causa del robo de foco al escribir). ✅
- `Escape` ahora llama `onCloseRef.current()`. ✅
- El foco se restaura al elemento disparador en el cleanup. ✅

### Observaciones menores (no bloqueantes)
- El bloque de `event.key === ' '` es **redundante**: solo hace `preventDefault()` en elementos no interactivos y no interviene en el cierre. Se puede eliminar para reducir ruido.
- `onCloseRef.current = onClose` se muta durante el render; es aceptable pero más correcto en `useLayoutEffect`.
- No hay test de regresión. `Modal.test.tsx` solo cubre `Escape`.

### Test requerido
- Abrir modal con input controlado, escribir N teclas y verificar que `document.activeElement` se mantiene en el input.
- Verificar que el foco vuelve al trigger al cerrar.

---

## #104 — Bucle de redirección tras cambio de contraseña obligatorio

### Estado: ❌ **el fix no compila y no resuelve el bucle**

Checkpoint, `src/app/dashboard/profile/change-password/ChangePasswordForm.tsx`:
```ts
import { update } from 'next-auth/react'; // línea 5
...
await update({}); // línea 41
```

**Problema:** `next-auth@5.0.0-beta.32` **no exporta `update` desde `next-auth/react`**. Verificado en `node_modules/next-auth/react.d.ts`: solo exporta `useSession`, `getSession`, `getCsrfToken`, `getProviders`, `signIn`, `signOut`, `SessionProvider`. `update` solo existe dentro del contexto de `SessionProvider`.

Consecuencias:
- `npm run check:types` / `npm run build` falla con **TS2305: no exported member 'update'**.
- En runtime, el `try/catch` oculta el error, se navega igual y el JWT sigue con `passwordMustChange: true` hasta 5 min (`SESSION_REVALIDATION_INTERVAL_MS = 5 * 60 * 1000`, `src/auth.ts:195`). **El bucle persiste.**
- La app **no tiene `SessionProvider`**, así que `useSession().update()` tampoco serviría sin montarlo.

### Corrección requerida (recomendada)
Actualizar la sesión desde el **server action**, sin `SessionProvider`:
```ts
// src/lib/user-actions.ts
import { auth, unstable_update } from '@/auth'; // o desde donde exportes NextAuth()

// tras actualizar la contraseña en BD con éxito:
await unstable_update({}); // dispara jwt(trigger: "update") y relee passwordMustChange de BD
```
`unstable_update` sí existe en esta versión (`node_modules/next-auth/index.d.ts`) y el callback `jwt` ya revalida con `trigger === "update"` (`src/auth.ts:199`).

Luego, en el formulario, mantener `router.push('/dashboard')` + `router.refresh()` **sin** importar `update`.

Alternativa válida: montar `SessionProvider` en un provider cliente y usar `session.update({})` desde el formulario.

### Tests requeridos
- Test del server action: tras `changePassword`, el token/sesión refleja `passwordMustChange: false`.
- E2E: login con contraseña temporal → cambio → llega a `/dashboard` sin rebotar.

---

## #105 — Portal público `/tickets/status` (TK-/teléfono) y aprobación pública

### Estado: ❌ parcial y con fallos de seguridad/funcionales

#### 1) Búsqueda por teléfono: **nunca encuentra** (bug de formato)
Checkpoint, `src/lib/repositories/implementations/prisma-ticket.repository.ts:105-112`:
```ts
const normalizedPhone = id.replace(/[\s\-\+\(\)]/g, ''); // "+502 5555-1234" -> "50255551234"
where: { customer: { phone: { contains: normalizedPhone } } }
```
Pero los teléfonos se guardan **con formato** (ej. `+52 55 1234 5678`, `prisma/seed.ts:182`). `contains("525512345678")` contra `"+52 55 1234 5678"` **no coincide**.

**Fix:** normalizar en escritura (guardar solo dígitos) o buscar variantes:
```ts
// Opción A (recomendada): normalizar phone al crear/editar Customer y comparar normalizado.
// Opción B: OR con formatos probables (dígitos, con +, con guiones).
```

#### 2) La aprobación pública **siempre falla**
Checkpoint, `src/components/tickets/TicketStatusCard.tsx:52`:
```ts
const result = await publicCustomerApproval(ticket.id, action);
```
- El use case compara `publicTicket.publicAccessToken !== candidateToken`.
- `publicAccessToken` tiene `@default(uuid())` (`prisma/schema.prisma:148`), distinto de `ticket.id`.
- `PUBLIC_TICKET_SELECT` **no selecciona** `publicAccessToken`.
- Resultado: `"Token de autorización inválido"` en todos los casos.

**Fix:** pasar el token real. El server page `src/app/tickets/status/[id]/page.tsx` ya conoce el `id` de la URL:
- Si `id` es el `publicAccessToken`, pasarlo como prop `approvalToken` al card y usarlo en `publicCustomerApproval(ticket.id, action, undefined, approvalToken)`.
- Si se accedió por número de ticket (enumerable), **no mostrar** botones de aprobación: exigir el enlace con token.
- No agregar `publicAccessToken` a `PUBLIC_TICKET_SELECT` (sería entregar el bearer secret a cualquiera que sepa el número de ticket).

#### 3) Fuga cross-tenant + PII en endpoint público
- La búsqueda por teléfono usa `prisma` global sin `tenantId` y `orderBy createdAt desc`: con el mismo teléfono en dos talleres puede devolver el ticket de **otro tenant**.
- Se agregó `customer.name` y `customer.phone` a `PUBLIC_TICKET_SELECT`: expone PII a cualquiera que consulte un ticket.

**Fix:** filtrar por tenant cuando aplique; si hay múltiples coincidencias por teléfono, devolver `null`/pedir código; no devolver `phone` completo (enmascarar) ni `name` si no es necesario.

#### 4) Violación de Rules of Hooks
`TicketStatusCard.tsx`:
```tsx
if (!ticket) { return <div>Error...</div>; } // línea 35
const [approvalAction, ...] = useState(...);  // líneas 43-45 ❌
```
Los hooks deben ir **antes** del `return` condicional. Mover el early-return después de los hooks (o eliminar el early-return).

#### 5) Lo que sí está bien
- `src/app/tickets/status/TicketSearchClient.tsx`: textos de ayuda actualizados.
- El buscador del home (`src/components/home/HomeTicketSearch.tsx`) ya aceptaba teléfono y redirige a `/tickets/status?query=...`.

### Tests requeridos
- Búsqueda por teléfono con formatos `+502 5555-1234`, `50255551234`, `5555-1234`.
- Búsqueda ambigua en 2 tenants → no filtra datos.
- Aprobación con token válido → `IN_PROGRESS`; con token inválido → error.
- Sin token → no se muestran botones.
- Reglas de hooks (lint) en `TicketStatusCard`.

---

## #106 — Crash por SKU nulo + límite 20 clientes

### Estado: ✅ corregido en el checkpoint
- `src/app/dashboard/pos/quotations/QuotationsClient.tsx`:
  ```ts
  (p.sku && p.sku.toLowerCase().includes(term))
  ```
  Evita `TypeError` cuando `sku` es `null`. ✅
- `src/use-cases/pos/POSUseCases.ts` (`GetCustomersForPOSUseCase`):
  - `take: 20` → `take: 50`
  - `select` ahora incluye `email`
  ✅

### Observación
`take: 50` es un parche, no paginación. La deuda de `.findMany()` sin paginar sigue en #111.

### Test requerido
- Repuesto con `sku: null` no rompe el filtro.
- `GetCustomersForPOS` devuelve > 20 y el email.

---

## Checklist de cierre (Definition of Done)

- [ ] Aplicar fixes selectivos del checkpoint (`98068a2`), no merge completo.
- [ ] #102: "Ver" cliente ya no da 404.
- [ ] #103: test de foco estable (escribir dentro del modal).
- [ ] #104: sin import `update` de `next-auth/react`; usar `unstable_update`; build pasa.
- [ ] #105: teléfono con formato funciona; aprobación con token funciona; sin PII/cross-tenant; hooks válidos.
- [ ] #106: test de SKU nulo y límite de clientes.
- [ ] `npm run check:all` en verde (`tsc`, `lint`, `test`, `build`).
- [ ] Actualizar `GITHUB_FIXES_SUMMARY.md` (rutas correctas) y `docs/ROADMAP_ISSUES_STATUS.md`.

## Comandos de verificación

```bash
git show --stat 98068a2
npm run check:types
npm run lint
npm run test
npm run build
```

## Nota sobre el resumen entregado

`GITHUB_FIXES_SUMMARY.md` describe cambios que:
- no están aplicados en el working tree;
- incluyen un archivo inexistente (`customers/[id]/page.tsx`);
- incluyen una ruta de archivo incorrecta (`src/app/components/tickets/...`);
- afirman un fix de #104 que no compila.

No debe usarse como evidencia de cierre de los issues.
