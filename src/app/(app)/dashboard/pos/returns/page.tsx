import { redirect } from 'next/navigation';
import Link from 'next/link';
import type { CreditNoteStatus, UserRole } from '@prisma/client';
import { auth } from '@/auth';
import { hasPermission } from '@/lib/auth-utils';
import { Card, CardBody, Button } from '@/components/ui';
import { getCreditNotesPaginated, getCreditNoteStats } from '@/lib/actions/credit-note-actions';
import { ReturnsClient } from './ReturnsClient';

export const metadata = {
  title: 'Devoluciones',
  description: 'Gestiona notas de crédito y devoluciones de ventas de mostrador.',
};

export const dynamic = 'force-dynamic';

const VALID_STATUSES: ReadonlySet<string> = new Set(['PENDING', 'PROCESSED', 'CANCELLED']);

export default async function ReturnsPage(props: {
    searchParams?: Promise<{
        page?: string;
        search?: string;
        status?: string;
    }>;
}) {
    const session = await auth();
    if (!session?.user?.tenantId) {
        redirect('/login');
    }

    const role = session.user.role as UserRole;
    const canAccessReturns =
        hasPermission(role, 'canCreateCreditNotes') ||
        hasPermission(role, 'canProcessRefunds') ||
        hasPermission(role, 'canCancelCreditNotes');

    if (!canAccessReturns) {
        return (
            <div style={{ maxWidth: '560px', margin: '3rem auto', width: '100%' }}>
                <Card>
                    <CardBody>
                        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.75rem', alignItems: 'center', padding: '1rem' }}>
                            <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-error-600)', margin: 0 }}>
                                Acceso denegado
                            </h1>
                            <p style={{ fontSize: '0.95rem', color: 'var(--color-text-secondary)', margin: 0 }}>
                                No tienes permisos para gestionar devoluciones y notas de crédito.
                            </p>
                            <Button as={Link} href="/dashboard" variant="primary" size="sm">
                                Volver al Dashboard
                            </Button>
                        </div>
                    </CardBody>
                </Card>
            </div>
        );
    }

    const searchParams = (await props.searchParams) ?? {};
    const parsedPage = Number.parseInt(searchParams.page ?? '1', 10);
    const currentPage = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
    const statusParam = searchParams.status && VALID_STATUSES.has(searchParams.status)
        ? (searchParams.status as CreditNoteStatus)
        : undefined;
    const searchParam = searchParams.search?.trim() || undefined;

    const [paginatedResult, stats] = await Promise.all([
        getCreditNotesPaginated({
            page: currentPage,
            pageSize: 20,
            status: statusParam,
            search: searchParam,
        }),
        getCreditNoteStats(),
    ]);

    return (
        <ReturnsClient
            initialCreditNotes={paginatedResult.items}
            stats={stats}
            pagination={{
                currentPage: paginatedResult.currentPage,
                totalPages: paginatedResult.totalPages,
                hasNextPage: paginatedResult.hasNextPage,
                hasPrevPage: paginatedResult.hasPrevPage,
                totalItems: paginatedResult.totalItems,
            }}
        />
    );
}
