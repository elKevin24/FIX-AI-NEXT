import { track } from '@vercel/analytics';

/**
 * Catálogo central de eventos de analítica de producto (issue #124).
 *
 * REGLA DE PRIVACIDAD: aquí solo entran eventos de conversión y props
 * enumerables/contadores no sensibles. Nunca emails, nombres, IDs, importes,
 * teléfonos, NIT/DPI, números de serie ni texto libre.
 */
export const ANALYTICS_EVENTS = {
  loginSuccess: 'login_success',
  ticketCreated: 'ticket_created',
  ticketResolved: 'ticket_resolved',
  posSaleCompleted: 'pos_sale_completed',
  cashRegisterOpened: 'cash_register_opened',
  exportGenerated: 'export_generated',
  reportViewed: 'report_viewed',
} as const;

export type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[keyof typeof ANALYTICS_EVENTS];

/**
 * Allowlist de props por evento. Cualquier clave que no esté aquí se descarta
 * antes de llegar a `track()`. Los valores además pasan por un saneado
 * (ver `isSafePropValue`).
 */
export const ANALYTICS_EVENT_PROP_ALLOWLIST = {
  [ANALYTICS_EVENTS.loginSuccess]: [],
  [ANALYTICS_EVENTS.ticketCreated]: ['deviceType', 'ticketCount'],
  [ANALYTICS_EVENTS.ticketResolved]: [],
  [ANALYTICS_EVENTS.posSaleCompleted]: ['itemCount', 'paymentMethod'],
  [ANALYTICS_EVENTS.cashRegisterOpened]: [],
  [ANALYTICS_EVENTS.exportGenerated]: ['format', 'resource'],
  [ANALYTICS_EVENTS.reportViewed]: [],
} as const satisfies Record<AnalyticsEvent, readonly string[]>;

type AllowedPropKey<E extends AnalyticsEvent> =
  (typeof ANALYTICS_EVENT_PROP_ALLOWLIST)[E][number];

export type AnalyticsEventProps<E extends AnalyticsEvent> = Partial<
  Record<AllowedPropKey<E>, string | number | boolean>
>;

export type SafeAnalyticsProps = Record<string, string | number | boolean>;

const MAX_STRING_LENGTH = 64;
const MAX_COUNTER_VALUE = 100_000;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Secuencias largas de dígitos: IDs, teléfonos, montos como string...
const LONG_DIGITS_PATTERN = /^\d{4,}$/;

/**
 * Solo acepta valores con forma de enum o contador:
 * - booleanos,
 * - enteros no negativos acotados,
 * - strings cortos, sin espacios, sin `@`, sin forma de UUID ni de ID numérico.
 */
function isSafePropValue(value: unknown): value is string | number | boolean {
  if (typeof value === 'boolean') return true;
  if (typeof value === 'number') {
    return (
      Number.isInteger(value) && value >= 0 && value <= MAX_COUNTER_VALUE
    );
  }
  if (typeof value === 'string') {
    if (value.length === 0 || value.length > MAX_STRING_LENGTH) return false;
    if (value.includes('@') || /\s/.test(value)) return false;
    if (UUID_PATTERN.test(value) || LONG_DIGITS_PATTERN.test(value)) return false;
    return true;
  }
  return false;
}

function isAnalyticsEvent(event: string): event is AnalyticsEvent {
  return Object.prototype.hasOwnProperty.call(
    ANALYTICS_EVENT_PROP_ALLOWLIST,
    event,
  );
}

/**
 * Filtra las props contra la allowlist del evento y descarta valores que no
 * tengan forma de enum/contador seguro.
 */
export function sanitizeAnalyticsProps<E extends AnalyticsEvent>(
  event: E,
  props?: AnalyticsEventProps<E> | Record<string, unknown>,
): SafeAnalyticsProps {
  const safeProps: SafeAnalyticsProps = {};
  if (!props) return safeProps;

  const source = props as Record<string, unknown>;
  for (const key of ANALYTICS_EVENT_PROP_ALLOWLIST[event]) {
    const value = source[key];
    if (isSafePropValue(value)) {
      safeProps[key] = value;
    }
  }
  return safeProps;
}

/**
 * Envía un evento permitido a Vercel Analytics.
 *
 * - No-op en SSR (`window` no existe).
 * - No-op para eventos fuera del catálogo.
 * - No-op si `track()` lanza (la analítica nunca debe romper la UI).
 *
 * @returns `true` si el evento llegó a `track()`.
 */
export function trackEvent<E extends AnalyticsEvent>(
  event: E,
  props?: AnalyticsEventProps<E>,
): boolean {
  if (!isAnalyticsEvent(event)) return false;
  if (typeof window === 'undefined') return false;

  const safeProps = sanitizeAnalyticsProps(event, props);
  try {
    track(
      event,
      Object.keys(safeProps).length > 0 ? safeProps : undefined,
    );
    return true;
  } catch {
    // La analítica es best-effort: nunca debe romper el flujo del usuario.
    return false;
  }
}

const firedOnceEvents = new Set<AnalyticsEvent>();

/**
 * Variante idempotente de `trackEvent` para eventos que solo deben contarse
 * una vez por carga de página (p. ej. `report_viewed`). Si `track()` falla no
 * se marca como enviado, de modo que un siguiente intento pueda reintentar.
 */
export function trackEventOnce<E extends AnalyticsEvent>(
  event: E,
  props?: AnalyticsEventProps<E>,
): boolean {
  if (firedOnceEvents.has(event)) return false;
  const sent = trackEvent(event, props);
  if (sent) firedOnceEvents.add(event);
  return sent;
}

/** Solo para tests: limpia el registro de eventos ya enviados. */
export function resetTrackedAnalyticsEvents(): void {
  firedOnceEvents.clear();
}

const DEFERRED_EVENT_STORAGE_PREFIX = 'fix:analytics:deferred:';
const DEFERRED_EVENT_TTL_MS = 60_000;

function deferredStorageKey(event: AnalyticsEvent): string {
  return `${DEFERRED_EVENT_STORAGE_PREFIX}${event}`;
}

/**
 * Marca un evento para dispararse tras una navegación que provoca un redirect
 * de Server Action (login, creación de ticket). El flag vive en
 * `sessionStorage` de la pestaña y caduca a los 60 s.
 */
export function deferAnalyticsEvent(event: AnalyticsEvent): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(deferredStorageKey(event), String(Date.now()));
  } catch {
    // sessionStorage puede no estar disponible (modo privado, permisos...).
  }
}

/** Descarta un evento diferido (p. ej. si la acción terminó en error). */
export function cancelDeferredAnalyticsEvent(event: AnalyticsEvent): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(deferredStorageKey(event));
  } catch {
    // sessionStorage puede no estar disponible.
  }
}

/**
 * Consume un evento diferido. Devuelve `true` una sola vez y solo si el flag
 * sigue vigente; siempre elimina el flag para evitar dobles disparos.
 */
export function consumeDeferredAnalyticsEvent(event: AnalyticsEvent): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const key = deferredStorageKey(event);
    const stored = window.sessionStorage.getItem(key);
    if (!stored) return false;
    window.sessionStorage.removeItem(key);
    const timestamp = Number(stored);
    return (
      Number.isFinite(timestamp) &&
      Date.now() - timestamp >= 0 &&
      Date.now() - timestamp <= DEFERRED_EVENT_TTL_MS
    );
  } catch {
    return false;
  }
}
