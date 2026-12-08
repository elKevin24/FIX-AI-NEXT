# Auditoría técnica — Issues #102, #103, #104, #105, #106

**Fecha de re-auditoría:** 2026-12-07
**Rama auditada:** `master`
**Commit auditado (HEAD):** `601dfcb`
**Working tree:** limpio (`git status --short` sin cambios)
**Antecedente:** los fixes ya fueron consolidados en `master` (commit `6c04294` + merges posteriores). Esta auditoría se hace contra el código real, no contra el checkpoint.

---

## Resumen ejecutivo

> ⚠️ **Bloqueante principal: el proyecto NO compila.**
> `npx tsc --noEmit` devuelve **25 errores de sintaxis en 10 archivos**. El merge dejó código duplicado y llaves/imports incompletos. Mientras eso no se corrija, ninguno de los 5 issues puede considerarse "entregado", aunque la lógica esté escrita.

| Issue | ¿Está el código en `master`? | ¿Funciona? | Veredicto |
|---|---|---|---|
| #102 | Sí | Sí (rutas existen) | ✅ **Corregido** |
| #103 | Sí | Sí, pero su test está roto | 🟡 **Corregido en fuente / test roto** |
| #104 | Sí | Implementación correcta (falta probar en runtime) | ✅ **Corregido** |
| #105 | Parcial | No | ❌ **No funciona + archivo no compila** |
| #106 | Sí | Lógica correcta, pero la página no compila | ❌ **No entregable** |

**Veredicto global:** la afirmación "los 5 issues están completos" es **falsa**. `master` está roto y #105 sigue sin funcionar. #102, #103 (fuente) y #104 están bien; #106 tiene el fix pero su pantalla no compila.

---

## Bloqueante de build (corregir antes que nada)

`npx tsc --noEmit` → **25 errores TS** en:

| Archivo | Error |
|---|---|
| `src/app/dashboard/pos/quotations/page.tsx(107,1)` | `'}' expected` — imports duplicados + llave faltante |
| `src/lib/audit-actions.ts(47,3)` (y 8 más) | Bloque de código pegado sin cerrar + cabecera duplicada |
| `src/lib/audit-service.ts(21,24)` | Imports duplicados (`auth`, `Prisma`, `headers`, `cookies`) y `getIp` declarado dos veces |
| `src/lib/quotation-actions.ts(91,1)` | Falta la firma de función sobre `assertPermission(...)` (se perdió `export async function markExpiredQuotations`) |
| `src/lib/invoice-actions.test.ts(326,1)` | `'}' expected` |
| `src/lib/pos-actions.test.ts(385,1)` | `'}' expected` |
| `src/lib/quotation-actions.test.ts(546,1)` | `'}' expected` |
| `src/lib/template-utils.test.ts(200,1)` | `'}' expected` |
| `src/components/ui/Modal.test.tsx(175,1)` | `Declaration or statement expected` (`});` de más) |
| `src/proxy.test.ts(187,3)` | `Expression expected` |

**Causa:** el merge de ramas no se resolvió; quedaron dos versiones del mismo bloque conviviendo (se ve claramente en `audit-service.ts`: imports duplicados en mayúsculas/minúsculas y dos `getIp`). No son conflictos de Git sin marcar (`<<<<<<<`), es código duplicado/truncado.

**Acción:** reparar esos 10 archivos y dejar `npm run check:types` en 0 errores. Después ejecutar `npm run build`.

---

## #102 — Enlaces Editar/Ver 404

### Estado: ✅ corregido

- `src/app/dashboard/parts/PartsClient.tsx:69` → `/dashboard/parts/${id}/edit`; la ruta `src/app/dashboard/parts/[id]/edit/page.tsx` **existe**.
- `src/app/dashboard/users/UsersClient.tsx:176` → `/dashboard/users/${id}/edit`; la ruta `src/app/dashboard/users/[id]/edit/page.tsx` **existe**.
- `src/app/dashboard/customers/CustomersClient.tsx:70` → "Ver" apunta a `/dashboard/customers/${id}`; la página `src/app/dashboard/customers/[id]/page.tsx` **ya existe**.
- Se migró el patrón `<Link><Button>` a `<Button as={Link}>`.

### Pendiente
- Añadir un test que verifique los `href` generados (evita regresión).
- `GITHUB_FIXES_SUMMARY.md` ya coincide en este punto.

---

## #103 — Robo de foco en `<Modal>`

### Estado: 🟡 fuente corregida, test roto

`src/components/ui/Modal.tsx`:
- `onCloseRef` en línea 44 y el efecto de teclado con dependencia `[isOpen]` en línea 141 → elimina el re-montaje del efecto en cada render (causa del robo de foco). ✅
- `Escape` llama `onCloseRef.current()` (línea 80). ✅
- Restaura el foco al disparador en el cleanup. ✅

### Bloqueante
- `src/components/ui/Modal.test.tsx(175)` tiene una llave `});` de más → **el test no compila** (parte de los 25 errores). El fix de #103 no se puede validar con la suite.

### Corrección requerida
1. Eliminar la llave sobrante en `Modal.test.tsx`.
2. Añadir test de foco: abrir modal con input controlado, escribir N teclas y verificar que `document.activeElement` sigue en el input; verificar retorno de foco al cerrar.

---

## #104 — Bucle de redirección tras cambio de contraseña obligatorio

### Estado: ✅ implementación correcta (validar en runtime)

Esta vez el enfoque sí es el adecuado:

- `src/app/dashboard/profile/change-password/page.tsx` monta `SessionProvider` (línea 4) envolviendo el formulario.
- `ChangePasswordForm.tsx` usa `useSession()` y obtiene `update` (líneas 5 y 17); tras el éxito llama `await updateRef.current()` (línea 46) y luego `router.push('/dashboard')` + `router.refresh()`.
- `src/auth.ts` revalida en `jwt` cuando `token.passwordMustChange === true` o `trigger === "update"` (línea 199) y relee el flag desde BD.
- `ChangePasswordUseCase` guarda `passwordMustChange: false` en BD (`UserManagementUseCases.ts:556`).
- El `session` callback expone `passwordMustChange` (líneas 184-186).

Con esto, tras cambiar la contraseña: BD=false → `update()` dispara `jwt(trigger:"update")` → token=false → el proxy deja pasar a `/dashboard`. El bucle queda resuelto.

### Pendiente
- Confirmar en runtime (login con contraseña temporal → cambio → dashboard) una vez que el build compile.
- Añadir test del server action/sesión verificando `passwordMustChange: false`.
- Nota de rendimiento: mientras el flag sea `true`, cada llamada al JWT consulta la BD. Es intencional, pero conviene documentarlo.

---

## #105 — Portal público `/tickets/status` y aprobación pública

### Estado: ❌ no funciona y el componente no compila

#### 1) `TicketStatusCard.tsx` no compila — `handleApproval` declarado dos veces
- Línea 82: primer `handleApproval` (usa `publicCustomerApproval(ticket.id, action)`, estado `approvalResult`).
- Línea 127: segundo `handleApproval` (usa `publicCustomerApproval(ticket.id, action, rejectionReason, approvalToken)`, estado `feedback`).
- `tsc` reporta `TS2451: Cannot redeclare block-scoped variable 'handleApproval'`.
- Además hay **dos bloques de UI** renderizando ambos estados (`feedback` en línea 327 y `approvalResult` en línea 340). Es el merge de dos versiones sin resolver.

**Corrección:** conservar **solo** la versión que pasa `approvalToken` y eliminar el handler, estado y JSX duplicados.

#### 2) La aprobación sigue fallando para búsquedas normales
`PublicCustomerApprovalUseCase.ts`:
```ts
const candidateToken = (approvalToken || cleanId).trim();
...
if (publicTicket.publicAccessToken && publicTicket.publicAccessToken !== candidateToken) {
    throw new Error("Token de autorización inválido");
}
```
`TicketSearchClient.tsx` hace `setApprovalToken(cleanQuery)`, es decir, pasa **lo que el usuario escribió**. Solo funciona si el usuario buscó exactamente el `publicAccessToken` (UUID secreto). Si buscó por:
- número de ticket (`SAT-2026-00001`) → token ≠ `publicAccessToken` → error.
- teléfono → token ≠ `publicAccessToken` → error.
- id del ticket → token ≠ `publicAccessToken` → error.

**Corrección:** el enlace de aprobación debe llevar el `publicAccessToken` en la URL/prop, no reutilizar el texto de búsqueda. Si se accedió por número/teléfono, no mostrar botones de aprobación.

#### 3) Búsqueda por teléfono: nunca coincide (bug de formato)
`prisma-ticket.repository.ts` (~línea 104):
```ts
const normalizedPhone = id.replace(/[\s\-\+\(\)]/g, ''); // "50255551234"
where: { customer: { phone: { contains: normalizedPhone } } }
```
Los teléfonos se guardan **con formato** (`prisma/seed.ts`: `'+52 55 1234 5678'`). `contains("525512345678")` contra `"+52 55 1234 5678"` **no coincide**.

**Corrección:** normalizar `Customer.phone` al crear/editar (guardar solo dígitos) y comparar contra la columna normalizada, o construir un `OR` con las variantes de formato.

#### 4) PII expuesta en el endpoint público
`PUBLIC_TICKET_SELECT` incluye:
```ts
customer: { select: { name: true, phone: true } },
```
Cualquiera que consulte un ticket obtiene nombre y teléfono del cliente. El comentario del archivo dice "returns only non-PII fields", pero no es cierto.

**Corrección:** quitar `phone` (o enmascararlo) y devolver `name` solo si es imprescindible.

#### 5) Fuga cross-tenant en búsqueda por teléfono
La búsqueda usa el `prisma` global **sin `tenantId`** y `orderBy createdAt desc`. Si el mismo teléfono existe en dos talleres, puede devolver el ticket de otro tenant.

**Corrección:** filtrar por tenant cuando aplique; si hay ambigüedad, devolver `null` o exigir un código adicional.

#### 6) Lo que sí quedó bien
- Los hooks ahora están **antes** del early return (el early return está en línea 70, después de los `useState`), así que la violación de Rules of Hooks se corrigió.
- `TicketSearchClient.tsx` pasa `approvalToken` al card.

### Tests requeridos
- Búsqueda por teléfono en formatos `+502 5555-1234`, `50255551234`, `5555-1234`.
- Mismo teléfono en 2 tenants → no filtra datos del otro.
- Aprobación con token válido → `IN_PROGRESS`; token inválido/número de ticket → sin botones o error claro.
- Render de `TicketStatusCard` (una sola UI de aprobación).

---

## #106 — Crash por SKU nulo + límite 20 clientes

### Estado: ❌ lógica corregida, pero la pantalla no compila

La lógica sí está:
- `QuotationsClient.tsx:104` → `(p.sku ?? '').toLowerCase().includes(term)` (no rompe con `sku: null`). ✅
- `POSUseCases.ts` (`GetCustomersForPOSUseCase`): `take: 50` y `select` incluye `email`. ✅

Pero el módulo de cotizaciones está roto por el merge:
- `src/app/dashboard/pos/quotations/page.tsx(107)` → `'}' expected`; además tiene imports duplicados (línea 2 y línea 8) de `getQuotationStats`/`markExpiredQuotations`.
- `src/lib/quotation-actions.ts(91)` → falta la firma de la función; el cuerpo de `markExpiredQuotations` quedó suelto después del comentario "Get all quotations with filters".

Por lo tanto **#106 no es entregable**: al no compilar la página, el fix no se puede usar.

### Observación
`take: 50` sigue siendo un parche, no paginación. La deuda de `.findMany()` sin paginar corresponde a #111.

### Tests requeridos
- Repuesto con `sku: null` no rompe el filtro.
- `GetCustomersForPOS` devuelve > 20 y el email.

---

## Checklist de cierre (Definition of Done)

- [ ] Reparar los 10 archivos con errores de sintaxis y dejar `npx tsc --noEmit` en 0.
- [ ] #103: quitar `});` sobrante de `Modal.test.tsx` y añadir test de foco.
- [ ] #105: eliminar el `handleApproval`/UI duplicados; pasar el `publicAccessToken` real; normalizar teléfono; quitar PII; filtrar por tenant.
- [ ] #106: reparar `pos/quotations/page.tsx` y `quotation-actions.ts`.
- [ ] Añadir tests de regresión para #102, #103, #104, #105, #106.
- [ ] `npm run check:all` en verde (`tsc`, `lint`, `test`, `build`).
- [ ] Actualizar `GITHUB_FIXES_SUMMARY.md` con el estado real.

## Comandos de verificación

```bash
git status --short
git rev-parse HEAD
npx tsc --noEmit
npm run lint
npm run test
npm run build
```

## Evidencia usada en esta auditoría

```text
HEAD = 601dfcb
git status --short = (vacío)
npx tsc --noEmit = 25 errores en 10 archivos

Modal.tsx: onCloseRef (44), deps [isOpen] (141)
TicketStatusCard.tsx: handleApproval en 82 y 127 (TS2451); feedback en 327; approvalResult en 340
prisma-ticket.repository.ts: contains(normalizedPhone) (~104); PUBLIC_TICKET_SELECT incluye customer.name + phone
prisma/seed.ts: phone '+52 55 1234 5678'
ChangePasswordForm.tsx: useSession/update (5, 17, 46)
change-password/page.tsx: SessionProvider (4)
auth.ts: shouldRevalidate con passwordMustChange/trigger (199)
UserManagementUseCases.ts: passwordMustChange: false (556)
QuotationsClient.tsx: (p.sku ?? '') (104)
POSUseCases.ts: take: 50 + email
pos/quotations/page.tsx(107) y quotation-actions.ts(91): errores de sintaxis
```

---

## Cierre posterior — 2026-12-07

Tras reparar la consolidación y actualizar Next.js, se repitió la verificación completa sobre `master` más el working tree de reparación.

### Resultado de verificación

- `npx tsc --noEmit`: **0 errores**.
- `npm run lint`: **0 errores**; queda 1 warning preexistente en `tests/e2e/auth.setup.ts`.
- `npm test`: **105 archivos y 985 pruebas pasadas**; 3 archivos y 5 pruebas omitidas.
- `npm run build`: **correcto con Next.js 16.5.1**, incluyendo la generación de 50 páginas.
- `npm run check:all`: **correcto**, también después de ejecutar `npm audit fix`.

### Hallazgos cerrados

- **#102:** los enlaces de Repuestos y Usuarios usan `/edit`; se migró `<Link><Button>` a `Button as={Link}`; existe la página de detalle de Cliente y hay tests de `href`.
- **#103:** se eliminó la llave sobrante de `Modal.test.tsx` y la asignación a `onCloseRef` durante render. Hay pruebas de foco al escribir, callback actualizado, Tab/Shift+Tab y atributos accesibles.
- **#104:** `SessionProvider` local + `useSession().update` antes de redirigir; el JWT revalida cuando `passwordMustChange === true`. La validación manual/E2E del recorrido queda pendiente.
- **#105:** se eliminaron los handlers y la UI duplicados. `approvalToken` llega por prop desde la URL/query y los botones solo se muestran con un token UUID. `publicAccessToken` no se añadió a `PUBLIC_TICKET_SELECT`. Los recibos usan ese token en el QR. Los hooks están antes del early return. La búsqueda telefónica normaliza ambos lados y devuelve `null` si hay coincidencias en más de un tenant; el teléfono se elimina del objeto público antes de devolverlo.
- **#106:** `pos/quotations/page.tsx` y `quotation-actions.ts` vuelven a compilar. El filtro acepta `sku: null`, la selección incluye `email` y el modal reutiliza `getCustomersForPOS(search)` con debounce. `take: 20` limita la ventana inicial; la paginación general sigue siendo deuda de #111.

### Dependencias y seguridad

- Next.js actualizado de **16.4.3 a 16.5.1** y `experimental.agentUpgrade: 'security'` configurado.
- `babel-plugin-react-compiler` instalado como `devDependency`.
- `npm audit fix` ejecutado sin `--force`: 20 paquetes actualizados y 5 eliminados. Quedan 23 avisos (21 moderados y 2 altos) que requieren cambios disruptivos y deben revisarse por separado.

### Pendientes

- Validación E2E/manual del cambio obligatorio de contraseña y de la aprobación pública con token.
- Revisión manual de las vulnerabilidades restantes (`exceljs`/`unzipper` y la cadena de `minimatch`).
- Actualizar `GITHUB_FIXES_SUMMARY.md` si se utiliza como evidencia de cierre.
- No se hizo push ni cierre automático de issues durante esta verificación.
