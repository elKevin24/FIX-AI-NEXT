import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { getPurchaseOrdersPaginated } from '@/lib/actions/purchase-order-actions';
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

interface PurchaseOrdersPageProps {
  searchParams?: Promise<{
    page?: string;
  }>;
}

export default async function PurchaseOrdersPage({
  searchParams,
}: PurchaseOrdersPageProps) {
  const session = await auth();
  if (!session?.user?.tenantId || !session.user.id) {
    redirect('/login');
  }

  const params = searchParams ? await searchParams : {};
  const page = Math.max(1, Number(params.page) || 1);

  const db = getTenantPrisma(session.user.tenantId, session.user.id);
  const [paginatedOrders, parts] = await Promise.all([
    getPurchaseOrdersPaginated(page, 20),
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
          <p className={styles['kpiValue']}>{paginatedOrders.stats.totalOrders}</p>
        </div>
        <div className={styles['kpiCard']}>
          <span className={styles['kpiLabel']}>Pendientes por Recibir</span>
          <p className={styles['kpiValue']}>{paginatedOrders.stats.pendingCount}</p>
        </div>
        <div className={styles['kpiCard']}>
          <span className={styles['kpiLabel']}>Inversión Recibida</span>
          <p className={styles['kpiValue']}>
            {formatCurrency(paginatedOrders.stats.receivedTotal)}
          </p>
        </div>
      </div>

      <PurchaseOrdersClient
        initialOrders={paginatedOrders.items}
        pagination={{
          currentPage: paginatedOrders.currentPage,
          totalPages: paginatedOrders.totalPages,
          hasNextPage: paginatedOrders.hasNextPage,
          hasPrevPage: paginatedOrders.hasPrevPage,
          totalItems: paginatedOrders.totalItems,
        }}
        parts={serializedParts}
        canManageStatus={canManageStatus}
        canCreate={canCreate}
      />
    </div>
  );
}
