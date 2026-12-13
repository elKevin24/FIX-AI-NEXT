export const DEFAULT_AUDIT_LOGS_LIMIT = 50;

export interface AuditLogsPageParams {
  offset: number;
  limit: number;
  action?: string;
}

/**
 * Construye el enlace de paginación conservando el filtro de acción y el
 * tamaño de página solicitados por el usuario.
 */
export function buildAuditLogsPageHref({ offset, limit, action }: AuditLogsPageParams): string {
  const params = new URLSearchParams();
  params.set('offset', String(offset));
  if (limit !== DEFAULT_AUDIT_LOGS_LIMIT) {
    params.set('limit', String(limit));
  }
  if (action) {
    params.set('action', action);
  }
  return `/dashboard/admin/audit-logs?${params.toString()}`;
}
