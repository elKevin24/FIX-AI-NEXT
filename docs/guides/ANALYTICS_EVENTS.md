# Analítica de producto: catálogo de eventos y privacidad

> Issue: **#124** · Implementación: `src/lib/analytics.ts`

La analítica de producto mide conversiones clave (login, tickets, POS, caja,
exportaciones, reportes) usando [Vercel Web Analytics](https://vercel.com/docs/analytics)
(`@vercel/analytics`, ya instalado). Antes solo se registraban pageviews; ahora
también se envían eventos personalizados **sin datos personales**.

## Arquitectura

- **`src/lib/analytics.ts`** centraliza el catálogo (`ANALYTICS_EVENTS`), la
  allowlist de props (`ANALYTICS_EVENT_PROP_ALLOWLIST`) y la función
  `trackEvent(event, props?)`.
- Toda prop se filtra contra la allowlist del evento: **las claves no
  permitidas se descartan** antes de llamar a `track()`.
- Además se descartan valores que no tengan forma de enum/contador seguro:
  strings con `@` o espacios, UUIDs, secuencias largas de dígitos, strings de
  más de 64 caracteres y números no enteros o fuera de rango.
- `trackEvent` es **no-op** en SSR, para eventos fuera del catálogo y si
  `track()` lanza. La analítica nunca debe romper la UI.
- **Idempotencia en cliente**: `trackEventOnce` evita duplicados por el doble
  montaje de efectos de React StrictMode (`report_viewed`). Los eventos que
  ocurren tras un redirect de Server Action (login, creación de ticket) usan
  `deferAnalyticsEvent` / `consumeDeferredAnalyticsEvent`: un flag en
  `sessionStorage` con TTL de 60 s que se consume **una sola vez**.

## Catálogo de eventos

| Evento | Dónde se dispara | Props permitidas |
| --- | --- | --- |
| `login_success` | Login exitoso (diferido desde `/login`, consumido en el layout del dashboard) | — |
| `ticket_created` | Creación de ticket (formulario de tickets; ruta con plantilla directa y ruta batch diferida) | `deviceType`, `ticketCount` |
| `ticket_resolved` | `ResolveTicketDialog` al resolver un ticket | — |
| `pos_sale_completed` | `POSClient` al completar una venta POS | `itemCount`, `paymentMethod` |
| `cash_register_opened` | `CashRegisterClient` al abrir caja | — |
| `export_generated` | `ExportButton` (tickets, repuestos, facturas, ventas POS) y export CSV de reportes | `format`, `resource` |
| `report_viewed` | Montaje de `/dashboard/reports` | — |

Las props son enums (`deviceType`, `paymentMethod`, `format`, `resource`) o
contadores (`itemCount`, `ticketCount`).

## Política de privacidad

**Nunca se envía** a la analítica:

- emails, nombres, teléfonos, NIT, DPI o números de serie;
- IDs de ticket, venta, cliente o usuario (UUIDs o numéricos);
- importes, precios, totales, descuentos o cualquier dato financiero;
- texto libre escrito por el usuario (notas, descripciones, informes).

Reglas para añadir eventos o props:

1. El evento debe entrar en `ANALYTICS_EVENTS` y en
   `ANALYTICS_EVENT_PROP_ALLOWLIST`.
2. Las props deben ser enums cerrados, booleanos o contadores no sensibles.
   Si un dato identifica a una persona, un ticket o un monto, **no va**.
3. Añadir el caso en `src/lib/analytics.test.ts` (allowlist, descarte de PII y
   valores no seguros).
4. Actualizar esta tabla.

Los datos los procesa Vercel Web Analytics como proveedor de analítica del
hosting; no se envían a terceros desde la aplicación y no se usan para
publicidad ni para perfilado de usuarios. La instrumentación es *best-effort*:
si la analítica falla o está bloqueada, la aplicación sigue funcionando igual.
