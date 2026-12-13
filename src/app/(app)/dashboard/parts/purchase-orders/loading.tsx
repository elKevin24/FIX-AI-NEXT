import { DashboardSkeleton } from '@/components/ui/DashboardSkeleton';

export default function PurchaseOrdersLoading() {
    return <DashboardSkeleton variant="table" label="Cargando órdenes de compra..." />;
}
