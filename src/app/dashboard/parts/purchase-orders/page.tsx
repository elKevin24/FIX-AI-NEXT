import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { getPurchaseOrders } from '@/lib/purchase-order-actions';
import { isAdmin, isManager, isViewer } from '@/lib/auth-utils';
import { formatCurrency } from '@/lib/utils';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui';
import PurchaseOrdersClient from './PurchaseOrdersClient';
import styles from './purchase-orders.module.css';

export const metadata = {
  title: 'Órdenes de Compra | Inventario',
  description: 'Gestión de órdenes de compra a proveedores y recepción atómica de stock.',
};

export default async function PurchaseOrdersPage() {
  const session = await auth();
  if (!session?.user?.tenantId || !session.user.id) {
    redirect('/login');
  }

  const db = getTenantPrisma(session.user.tenantId, session.user.id);
  const [orders, parts] = await Promise.all([
    getPurchaseOrders(),
    db.part.findMany({
      select: {
        id: true,
        name: true,
        sku: true,
        cost: true,
        quantity: true,
      },
      orderBy: { name: 'asc' },
      take: 200,
    }),
  ]);

  const serializedParts = parts.map((p) => ({
    id: p.id,
    name: p.name,
    sku: p.sku || '-',
    cost: Number(p.cost),
    quantity: p.quantity,
  }));

  const pendingCount = orders.filter((o) => o.status === 'PENDING').length;
  const receivedTotal = orders
    .filter((o) => o.status === 'RECEIVED')
    .reduce((acc, o) => acc + o.totalCost, 0);

  const canManageStatus = isAdmin(session.user.role) || isManager(session.user.role);
  const canCreate = !isViewer(session.user.role);

  return (
    <div className={styles['container']}>
      <PageHeader
        title="Órdenes de Compra"
        subtitle="Abastecimiento de repuestos e incremento automático de stock al recibir"
        actions={
          <Button as={Link} href="/dashboard/parts" variant="outline">
            ← Volver a Inventario
          </Button>
        }
      />

      <div className={styles['kpiStrip']}>
        <div className={styles['kpiCard']}>
          <span className={styles['kpiLabel']}>Órdenes Totales</span>
          <p className={styles['kpiValue']}>{orders.length}</p>
        </div>
        <div className={styles['kpiCard']}>
          <span className={styles['kpiLabel']}>Pendientes por Recibir</span>
          <p className={styles['kpiValue']}>{pendingCount}</p>
        </div>
        <div className={styles['kpiCard']}>
          <span className={styles['kpiLabel']}>Inversión Recibida</span>
          <p className={styles['kpiValue']}>{formatCurrency(receivedTotal)}</p>
        </div>
      </div>

      <PurchaseOrdersClient
        initialOrders={orders}
        parts={serializedParts}
        canManageStatus={canManageStatus}
        canCreate={canCreate}
      />
    </div>
  );
}
