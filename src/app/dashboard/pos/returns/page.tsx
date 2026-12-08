import { redirect } from 'next/navigation';
import Link from 'next/link';
import type { UserRole } from '@prisma/client';
import { auth } from '@/auth';
import { hasPermission } from '@/lib/auth-utils';
import { Card, CardBody, Button } from '@/components/ui';
import { getCreditNotes, getCreditNoteStats } from '@/lib/credit-note-actions';
import { ReturnsClient } from './ReturnsClient';

export const metadata = {
  title: 'Devoluciones',
  description: 'Gestiona notas de crédito y devoluciones de ventas de mostrador.',
};

export const dynamic = 'force-dynamic';

export default async function ReturnsPage() {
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

    const [creditNotes, stats] = await Promise.all([
        getCreditNotes(),
        getCreditNoteStats(),
    ]);

    return (
        <ReturnsClient
            initialCreditNotes={creditNotes}
            stats={stats}
        />
    );
}
