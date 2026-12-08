import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { hasPermission } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';
import { Card, CardBody, Button } from '@/components/ui';
import { getPOSSales, getPOSSalesStats } from '@/lib/pos-actions';
import SalesHistoryClient from './SalesHistoryClient';

export const metadata = {
  title: 'Historial de Ventas',
  description: 'Consulta el historial completo de ventas de mostrador del taller.',
};

export default async function SalesHistoryPage() {
    const session = await auth();

    if (!session?.user?.tenantId) {
        redirect('/login');
    }

    const role = session.user.role as UserRole;
    if (!hasPermission(role, 'canCreatePOSSale') && !hasPermission(role, 'canVoidPOSSale')) {
        return (
            <div style={{ maxWidth: '560px', margin: '3rem auto', width: '100%' }}>
                <Card>
                    <CardBody>
                        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.75rem', alignItems: 'center', padding: '1rem' }}>
                            <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-error-600)', margin: 0 }}>
                                Acceso denegado
                            </h1>
                            <p style={{ fontSize: '0.95rem', color: 'var(--color-text-secondary)', margin: 0 }}>
                                No tienes permisos para ver el historial de ventas POS.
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

    const [sales, stats] = await Promise.all([
        getPOSSales(),
        getPOSSalesStats(),
    ]);

    return <SalesHistoryClient initialSales={sales} stats={stats} />;
}
