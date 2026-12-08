import { redirect } from 'next/navigation';
import Link from 'next/link';
import { UserRole } from '@prisma/client';
import { auth } from '@/auth';
import { hasPermission } from '@/lib/auth-utils';
import { Card, CardBody, Button } from '@/components/ui';
import { getQuotations, getQuotationStats, markExpiredQuotations } from '@/lib/quotation-actions';
import { getPartsForPOS, getCustomersForPOS } from '@/lib/pos-actions';
import { getTenantSettings } from '@/lib/tenant-settings-actions';
import { QuotationsClient } from './QuotationsClient';

export const metadata = {
  title: 'Cotizaciones',
  description: 'Crea y da seguimiento a cotizaciones de venta para tus clientes.',
};

export const dynamic = 'force-dynamic';

export default async function QuotationsPage() {
    const session = await auth();
    if (!session?.user?.tenantId) {
        redirect('/login');
    }

    const role = session.user.role as UserRole;
    if (!hasPermission(role, 'canManageQuotations') && !hasPermission(role, 'canConvertQuotationToSale')) {
        return (
            <div style={{ maxWidth: '560px', margin: '3rem auto', width: '100%' }}>
                <Card>
                    <CardBody>
                        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.75rem', alignItems: 'center', padding: '1rem' }}>
                            <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-error-600)', margin: 0 }}>
                                Acceso denegado
                            </h1>
                            <p style={{ fontSize: '0.95rem', color: 'var(--color-text-secondary)', margin: 0 }}>
                                No tienes permisos para gestionar cotizaciones.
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

    // Mark expired quotations on page load only for authorized roles
    if (hasPermission(role, 'canManageQuotations')) {
        await markExpiredQuotations();
    }

    const [quotations, stats, parts, customers, settings] = await Promise.all([
        getQuotations(),
        getQuotationStats(),
        getPartsForPOS(),
        getCustomersForPOS(),
        getTenantSettings(),
    ]);

    return (
        <QuotationsClient
            initialQuotations={quotations}
            stats={stats}
            parts={parts as any}
            customers={customers as any}
            taxRate={settings?.taxRate ? Number(settings.taxRate) : 12}
        />
    );
}
