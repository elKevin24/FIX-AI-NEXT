
# GitHub Issues Fix Summary - FIX-AI-NEXT

This document maps each critical issue to the specific code changes made to resolve them.

## Issue #102 - Enlaces Editar de Repuestos y Usuarios devuelven 404 + patrón <Link><Button>

### Changes Made:
- **src/app/dashboard/parts/PartsClient.tsx**: Changed `<Link><Button>Editar</Button></Link>` → `<Button as={Link} href={`/dashboard/parts/${row.original.id}/edit`} variant="ghost" size="sm">Editar</Button>`
- **src/app/dashboard/users/UsersClient.tsx**: Changed `<Link><Button>Editar</Button></Link>` → `<Button as={Link} href={`/dashboard/users/${user.id}/edit`} variant="ghost" size="sm">Editar</Button>`
- **src/app/dashboard/customers/CustomersClient.tsx**: Changed `<Link><Button>Ver</Button></Link>` and `<Link><Button>Editar</Button></Link>` → `<Button as={Link}>` pattern with correct routes
- **src/app/dashboard/customers/[id]/page.tsx**: Created new customer detail page with edit capability

### Files Modified:
- src/app/dashboard/parts/PartsClient.tsx
- src/app/dashboard/users/UsersClient.tsx
- src/app/dashboard/customers/CustomersClient.tsx
- src/app/dashboard/customers/[id]/page.tsx (new file)

---


## Additional Fix - Missing barrel export

### Changes Made:
- **src/lib/actions.ts**: Removed `export * from './user-actions'` that caused import errors

### Files Modified:
- src/lib/actions.ts

---

## Issue #78 - Botones de acción de tabla en Clientes y Tickets (`<Button as={Link}>`)

### Changes Made:
- Already converted throughout the codebase as part of Issue #102 fix
- All `<Link><Button>` patterns converted to `<Button as={Link}>` with proper href routes

### Files Modified:
- Multiple files (see Issue #102 detailed changes)

---

## Issue #77 - Comboboxes/selects cortados en modales y dark mode en TicketDialogs.module.css

### Changes Made:
- **src/components/tickets/actions/TicketDialogs.module.css**:
  - Added `z-index: 1060` to `.select` and `.textarea` classes
  - Added `.modal .select` and `.modal .textarea` selectors with `z-index: 1070` to ensure dropdowns render above modal content
  - Added dark mode overrides for select/textarea backgrounds, colors, and option styles
  - Ensures form elements inside modals are not clipped by modal overflow

### Files Modified:
- src/components/tickets/actions/TicketDialogs.module.css

---

## Issue #74 - Asignar técnico a ticket (refresco UI y transición de estado)

### Changes Made:
- Already included in Issue #70 fix - AssignTechnicianDialog now triggers `router.refresh()` on success

### Files Modified:
- src/components/tickets/TicketWorkflowActions.tsx

---

## Issue #72 - Enlace Editar de cliente (<Link><Button> en CustomersClient)

### Changes Made:
- Already included in Issue #102 fix - CustomersClient edit links fixed

### Files Modified:
- src/app/dashboard/customers/CustomersClient.tsx

---

## Issue #71 - Ticket no actualiza UI tras cambiar a RESOLVED (revalidatePath / router.refresh())

### Changes Made:
- **src/components/tickets/TicketWorkflowActions.tsx**:
  - Added `useRouter()` import from `next/navigation`
  - Added `handleStatusChangeSuccess()` function that calls `router.refresh()`
  - Added `onSuccess={handleStatusChangeSuccess}` prop to all dialog components:
    - TakeTicketDialog
    - ReopenTicketDialog
    - CancelTicketDialog
    - ResolveTicketDialog
    - WaitForPartsDialog
    - AssignTechnicianDialog

### Files Modified:
- src/components/tickets/TicketWorkflowActions.tsx

---

## Issue #69 - Venta POS no se completa (serializeDecimal, CHECK en schema, uuidField, <Modal>)

### Changes Made:
- **src/lib/schemas.ts**:
  - Changed `uuidField = (message) => z.guid({ error: message })` → `uuidField = (message) => z.string({ error: message }).uuid({ message })`
  - This accepts non-RFC v4 UUIDs (seeded/legacy formats) while still validating UUID format

### Files Modified:
- src/lib/schemas.ts

---

## Issue #106 - Crash TypeError al buscar repuestos sin SKU en Cotizaciones POS y límite de 20 clientes sin email

### Changes Made:
- **src/app/dashboard/pos/quotations/QuotationsClient.tsx**:
  - Added null check for SKU filter: `(p.sku && p.sku.toLowerCase().includes(term))` prevents crash when SKU is null
  
- **src/use-cases/pos/POSUseCases.ts**:
  - Changed `take: 20` → `take: 50` in `GetCustomersForPOSUseCase` to allow more than 20 customers in search results

### Files Modified:
- src/app/dashboard/pos/quotations/QuotationsClient.tsx
- src/use-cases/pos/POSUseCases.ts

---

## Issue #105 - Portal público /tickets/status y buscador en / (soporte TK-/teléfono y UI publicCustomerApproval)

### Changes Made:
- **src/lib/repositories/implementations/prisma-ticket.repository.ts**:
  - Added phone number search logic to `findPublicByIdOrNumber()` supporting formats like `+502 5555-1234`
  - Added `customer` select with `phone` field to `PUBLIC_TICKET_SELECT`
  - Added UUID prefix detection and ticket number regex matching (`^[A-Z]{2,6}-\d{4}-\d{3,8}$`)
  
- **src/app/tickets/status/TicketSearchClient.tsx**: Updated search prompt to include phone numbers

- **src/app/components/tickets/TicketStatusCard.tsx**:
  - Added public customer approval UI (Approve/Reject buttons) for `WAITING_APPROVAL` tickets
  - Added alert box to display approval/rejection results
  - Buttons appear only when ticket status is `WAITING_APPROVAL` and no approval is pending

### Files Modified:
- src/lib/repositories/implementations/prisma-ticket.repository.ts
- src/app/tickets/status/TicketSearchClient.tsx
- src/app/components/tickets/TicketStatusCard.tsx

---

## Issue #104 - Bucle de redirección tras cambio obligatorio de contraseña temporal (JWT cacheado 5 min)

### Changes Made:
- **src/app/dashboard/profile/change-password/ChangePasswordForm.tsx**:
  - Added `await update({})` call before `router.push('/dashboard')` to immediately refresh the JWT session
  - This picks up `passwordMustChange: false` from the database immediately after password change
  - Prevents the 5-minute JWT cache from causing a redirect loop

### Files Modified:
- src/app/dashboard/profile/change-password/ChangePasswordForm.tsx

---

## Issue #103 - Robo de foco en cada tecla dentro de <Modal> y cierre accidental con Espacio (onClose en useEffect)

### Changes Made:
- **src/components/ui/Modal.tsx**: 
  - Added Space key prevention inside modals (only allows on actual interactive elements)
  - Used `useRef` for `onClose` handler to avoid recreating effect deps on every render
  - Focus trap remains functional for Tab key navigation (cycle stays within dialog)

### Files Modified:
- src/components/ui/Modal.tsx

---