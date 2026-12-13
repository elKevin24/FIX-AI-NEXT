import { describe, expect, it } from 'vitest';
import { buildAuditLogsPageHref, DEFAULT_AUDIT_LOGS_LIMIT } from './auditLogsPagination';

describe('buildAuditLogsPageHref', () => {
  it('preserva el filtro de acción y el límite al paginar', () => {
    const href = buildAuditLogsPageHref({ offset: 100, limit: 25, action: 'LOGIN_SUCCESS' });
    expect(href).toBe('/dashboard/admin/audit-logs?offset=100&limit=25&action=LOGIN_SUCCESS');
  });

  it('omite el límite por defecto para mantener URLs limpias', () => {
    const href = buildAuditLogsPageHref({ offset: DEFAULT_AUDIT_LOGS_LIMIT, limit: DEFAULT_AUDIT_LOGS_LIMIT });
    expect(href).toBe(`/dashboard/admin/audit-logs?offset=${DEFAULT_AUDIT_LOGS_LIMIT}`);
  });

  it('permite volver a la primera página conservando filtros', () => {
    const href = buildAuditLogsPageHref({ offset: 0, limit: 10, action: 'USER_UPDATED' });
    expect(href).toBe('/dashboard/admin/audit-logs?offset=0&limit=10&action=USER_UPDATED');
  });
});
