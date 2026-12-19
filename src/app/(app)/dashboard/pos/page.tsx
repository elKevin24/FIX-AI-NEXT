import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { hasPermission } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';
import { Card, CardBody, Button } from '@/components/ui';
import { getPartsForPOS, getCustomersForPOS } from '@/lib/actions/pos-actions';
import { getTenantSettings } from '@/lib/actions/tenant-settings-actions';
import { getOpenCashRegister } from '@/lib/actions/cash-register-actions';
import POSClient from './POSClient';
import { serializeDecimal } from '@/lib/utils';

export const metadata = {
    title: 'Punto de Venta (POS)',
    description: 'Ventas directas de mostrador, cobros rápidos y emisión de tickets.',
    openGraph: {
        title: 'Punto de Venta | FIX Workshop',
        description: 'Ventas directas de mostrador, cobros rápidos y emisión de tickets.',
    },
};

export default async function POSPage() {
    const session = await auth();

    if (!session?.user?.tenantId) {
        redirect('/login');
    }

    if (!hasPermission(session.user.role as UserRole, 'canCreatePOSSale')) {
        return (
            <div style={{ maxWidth: '560px', margin: '3rem auto', width: '100%' }}>
                <Card>
                    <CardBody>
                        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.75rem', alignItems: 'center', padding: '1rem' }}>
                            <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-error-600)', margin: 0 }}>
                                Acceso denegado
                            </h1>
                            <p style={{ fontSize: '0.95rem', color: 'var(--color-text-secondary)', margin: 0 }}>
                                No tienes permisos para acceder al Punto de Venta.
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

    // Fetch initial data
    const [parts, customers, settings, openCashRegister] = await Promise.all([
        getPartsForPOS(),
        getCustomersForPOS(),
        getTenantSettings(),
        getOpenCashRegister(),
    ]);

    const serializedSettings = serializeDecimal(settings);
    const serializedRegister = serializeDecimal(openCashRegister);

    return (
        <POSClient
            initialParts={parts}
            initialCustomers={customers}
            taxRate={serializedSettings?.taxRate ?? 12}
            initialOpenCashRegister={
                serializedRegister?.isOpen
                    ? { id: serializedRegister.id, name: serializedRegister.name }
                    : null
            }
        />
    );
}
