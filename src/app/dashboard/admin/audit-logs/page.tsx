import { auth } from "@/auth";
import { getAuditLogs, getActiveSessionsAndPresence } from "@/lib/audit-actions";
import { redirect } from "next/navigation";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import { isAdmin, isManager } from "@/lib/auth-utils";
import { AuditAction } from "@prisma/client";
import ActiveSessionsSection from "./ActiveSessionsSection";
import styles from "./audit-logs.module.css";

export const metadata = {
    title: "Registros de Auditoría",
    description: "Consulta el historial de acciones y cambios realizados en el sistema.",
};

interface AuditLogEntry {
    id: string;
    createdAt: Date | string;
    action: string;
    details: string | null;
    user?: {
        name: string | null;
        email: string | null;
    } | null;
}

export default async function AuditLogsPage(props: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
    const searchParams = await props.searchParams;
    const session = await auth();

    if (!session?.user?.tenantId) {
        redirect("/login");
    }

    if (!isAdmin(session.user.role) && !isManager(session.user.role)) {
        redirect("/dashboard");
    }

    const tenantId = session.user.tenantId;
    const rawLimit = typeof searchParams['limit'] === 'string' && searchParams['limit'].trim() !== ''
        ? Number(searchParams['limit'])
        : NaN;
    const limit = Number.isFinite(rawLimit)
        ? Math.min(Math.max(1, Math.trunc(rawLimit)), 100)
        : 50;

    const rawOffset = typeof searchParams['offset'] === 'string' && searchParams['offset'].trim() !== ''
        ? Number(searchParams['offset'])
        : NaN;
    const offset = Number.isFinite(rawOffset)
        ? Math.max(0, Math.trunc(rawOffset))
        : 0;

    const rawAction = typeof searchParams['action'] === 'string' ? searchParams['action'] : undefined;
    const validActions = new Set<string>(Object.values(AuditAction));
    const actionParam = rawAction && validActions.has(rawAction)
        ? (rawAction as AuditAction)
        : undefined;

    const [{ logs, total }, { sessions, presence }] = await Promise.all([
        getAuditLogs(tenantId, limit, offset, {
            ...(actionParam ? { action: actionParam } : {}),
        }),
        getActiveSessionsAndPresence(),
    ]);

    const buildPageHref = (nextOffset: number) => {
        const params = new URLSearchParams();
        params.set('offset', String(nextOffset));
        if (limit !== 50) params.set('limit', String(limit));
        if (actionParam) params.set('action', actionParam);
        return `/dashboard/admin/audit-logs?${params.toString()}`;
    };

    return (
        <div className={styles['container']}>
            <PageHeader
                title="Registros de Auditoría"
                actions={
                    <div className={styles['totalBadge']}>
                        Total: {total} registros
                    </div>
                }
            />

            <ActiveSessionsSection
                sessions={sessions}
                presence={presence}
                canRevoke={isAdmin(session.user.role)}
            />

            <div className={styles['tableCard']}>
                <div className={styles['tableScroll']}>
                    <table className={styles['table']}>
                        <caption className="sr-only">Registro de auditoría del sistema</caption>
                        <thead className={styles['thead']}>
                            <tr>
                                <th scope="col" className={styles['th']}>Fecha</th>
                                <th scope="col" className={styles['th']}>Usuario</th>
                                <th scope="col" className={styles['th']}>Acción</th>
                                <th scope="col" className={styles['th']}>Detalles</th>
                            </tr>
                        </thead>
                        <tbody>
                            {logs.length === 0 ? (
                                <tr>
                                    <td colSpan={4} className={styles['emptyCell']}>
                                        No hay registros de auditoría disponibles.
                                    </td>
                                </tr>
                            ) : (
                                (logs as AuditLogEntry[]).map((log) => (
                                    <tr key={log.id} className={styles['row']}>
                                        <td className={`${styles['td']} ${styles['dateCell']}`}>
                                            {new Date(log.createdAt).toLocaleString()}
                                        </td>
                                        <td className={styles['td']}>
                                            <div className={styles['userName']}>{log.user?.name || 'Sistema'}</div>
                                            {log.user?.email && (
                                                <div className={styles['userEmail']}>{log.user.email}</div>
                                            )}
                                        </td>
                                        <td className={styles['td']}>
                                            <span className={styles['actionBadge']}>
                                                {log.action}
                                            </span>
                                        </td>
                                        <td className={`${styles['td']} ${styles['detailsCell']}`}>
                                            {log.details || '-'}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <nav className={styles['pagination']} aria-label="Paginación de registros de auditoría">
                {offset > 0 && (
                    <Link
                        href={buildPageHref(Math.max(0, offset - limit))}
                        className={styles['pageLink']}
                    >
                        Anterior
                    </Link>
                )}
                {offset + limit < total && (
                    <Link
                        href={buildPageHref(offset + limit)}
                        className={styles['pageLink']}
                    >
                        Siguiente
                    </Link>
                )}
            </nav>
        </div>
    );
}
