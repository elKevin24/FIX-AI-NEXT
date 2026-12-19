import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { hasPermission } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';
import { Card, CardBody, Button } from '@/components/ui';
import { getOpenCashRegister } from '@/lib/actions/cash-register-actions';
import CashRegisterClient from './CashRegisterClient';
import { serializeDecimal } from '@/lib/utils';

export const metadata = {
  title: 'Caja Registradora',
  description: 'Control de flujo de efectivo, aperturas y cierres de caja diario del taller.',
  openGraph: {
    title: 'Caja Registradora | FIX Workshop',
    description: 'Control de flujo de efectivo, aperturas y cierres de caja diario del taller.',
  },
};

export default async function CashRegisterPage() {
  const session = await auth();

  if (!session?.user?.tenantId) {
    redirect('/login');
  }

  const role = session.user.role as UserRole;
  const canAccessCashRegister =
    hasPermission(role, 'canManageCashRegister') ||
    hasPermission(role, 'canCloseCashRegister') ||
    hasPermission(role, 'canGenerateCashCut');

  if (!canAccessCashRegister) {
    return (
      <div style={{ maxWidth: '560px', margin: '3rem auto', width: '100%' }}>
        <Card>
          <CardBody>
            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '0.75rem', alignItems: 'center', padding: '1rem' }}>
              <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-error-600)', margin: 0 }}>
                Acceso denegado
              </h1>
              <p style={{ fontSize: '0.95rem', color: 'var(--color-text-secondary)', margin: 0 }}>
                No tienes permisos para gestionar la caja registradora.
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

  const openRegister = await getOpenCashRegister();
  const serializedRegister = serializeDecimal(openRegister);

  return <CashRegisterClient initialOpenRegister={serializedRegister} />;
}
