'use client';

import { useEffect, useId, useState, useTransition } from 'react';
import dynamic from 'next/dynamic';
import { Download } from 'lucide-react';
import { getReportData } from '@/lib/actions/report-actions';
import { formatCurrency, TICKET_STATUS_LABELS } from '@/lib/utils';
import { ANALYTICS_EVENTS, trackEvent, trackEventOnce } from '@/lib/analytics';
import { Button } from '@/components/ui';
import PageHeader from '@/components/PageHeader';
import styles from './reports.module.css';

// Lazy-load: recharts no se incluye en el bundle inicial (Fase 2.5)
const FinanceHistoryChart = dynamic(
  () => import('./ReportsCharts').then((m) => m.FinanceHistoryChart),
  { ssr: false, loading: () => <div style={{ height: 300 }} aria-busy="true" /> }
);
const TicketsByStatusChart = dynamic(
  () => import('./ReportsCharts').then((m) => m.TicketsByStatusChart),
  { ssr: false, loading: () => <div style={{ height: 300 }} aria-busy="true" /> }
);

export interface ReportData {
  ticketsByStatus: Array<{ status: string; count: number }>;
  technicianMetrics: Array<{ name: string; closed: number; active: number; total: number }>;
  finances: {
    totalRevenue: number;
    invoiceRevenue: number;
    posRevenue: number;
    totalLaborRevenue: number;
    totalPartsRevenue: number;
    history: Array<{ date: string; invoice: number; pos: number }>;
  };
  inventory: {
    totalItems: number;
    totalQuantity: number;
    lowStockParts: number;
    totalStockValue: number;
    topSelling: Array<{ name: string; quantity: number; total: number }>;
  };
}

interface Props {
  initialData: ReportData;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function ReportsClient({ initialData }: Props) {
  const startDateId = useId();
  const endDateId = useId();
  const [data, setData] = useState<ReportData>(initialData);
  const [isPending, startTransition] = useTransition();

  // Idempotente: trackEventOnce evita duplicados por el doble montaje de
  // efectos de React StrictMode.
  useEffect(() => {
    trackEventOnce(ANALYTICS_EVENTS.reportViewed);
  }, []);

  // Date range state
  const today = new Date();
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(today.getDate() - 30);

  const [startDate, setStartDate] = useState(thirtyDaysAgo.toISOString().split('T')[0] || '');
  const [endDate, setEndDate] = useState(today.toISOString().split('T')[0] || '');

  const handleUpdate = () => {
    startTransition(async () => {
      const newData = await getReportData(new Date(startDate || ''), new Date(endDate || ''));
      setData(newData as ReportData);
    });
  };

  const handleExportCsv = () => {
    const rows: Array<Array<string | number>> = [
      ['Reporte General FIX Workshop', `${startDate} a ${endDate}`],
      [],
      ['RESUMEN FINANCIERO'],
      ['Concepto', 'Monto'],
      ['Facturación', data.finances.invoiceRevenue.toFixed(2)],
      ['Ventas POS', data.finances.posRevenue.toFixed(2)],
      ['Ingresos Totales', data.finances.totalRevenue.toFixed(2)],
      [],
      ['INVENTARIO GLOBAL'],
      ['Items Únicos', data.inventory.totalItems],
      ['Unidades en Stock', data.inventory.totalQuantity],
      ['Stock Bajo', data.inventory.lowStockParts],
      ['Valor Total Stock', data.inventory.totalStockValue.toFixed(2)],
      [],
      ['ESTADO DE TICKETS'],
      ['Estado', 'Cantidad'],
      ...data.ticketsByStatus.map((s) => [TICKET_STATUS_LABELS[s.status] || s.status, s.count]),
      [],
      ['PRODUCTIVIDAD DE TÉCNICOS'],
      ['Técnico', 'Resueltos', 'Activos', 'Total Asignados'],
      ...data.technicianMetrics.map((t) => [t.name, t.closed, t.active, t.total]),
    ];

    const csvContent = '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reporte-${startDate || 'inicio'}-${endDate || 'fin'}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    trackEvent(ANALYTICS_EVENTS.exportGenerated, {
      format: 'csv',
      resource: 'reports',
    });
  };

  const statusData = data.ticketsByStatus.map((s) => ({
    name: TICKET_STATUS_LABELS[s.status] || s.status,
    value: s.count
  }));

  return (
    <div className={styles['reportsPage']}>
      <PageHeader
        title="Reportes y Estadísticas"
        actions={
          <div className={styles['filters']}>
            <div className={styles['filterGroup']}>
              <label htmlFor={startDateId}>Desde</label>
              <input
                id={startDateId}
                type="date"
                className={styles['input']}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className={styles['filterGroup']}>
              <label htmlFor={endDateId}>Hasta</label>
              <input
                id={endDateId}
                type="date"
                className={styles['input']}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
            <div className={styles['filterActions']}>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleUpdate}
                isLoading={isPending}
                disabled={isPending}
              >
                {isPending ? 'Cargando...' : 'Actualizar'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleExportCsv}
                leftIcon={<Download size={15} aria-hidden="true" />}
              >
                Exportar CSV
              </Button>
            </div>
          </div>
        }
      />

      <div className={styles['grid']}>
        {/* Financial Overview */}
        <div className={styles['card']} style={{ gridColumn: 'span 2' }}>
          <h2 className={styles['cardTitle']}>Ingresos Totales</h2>
          <div className={styles['statGrid']} style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: '2rem' }}>
            <div className={styles['statItem']}>
              <span className={styles['statLabel']}>Facturación</span>
              <span className={`${styles['statValue']} ${styles['valueInvoice']}`}>
                {formatCurrency(data.finances.invoiceRevenue)}
              </span>
            </div>
            <div className={styles['statItem']}>
              <span className={styles['statLabel']}>Ventas POS</span>
              <span className={`${styles['statValue']} ${styles['valuePos']}`}>
                {formatCurrency(data.finances.posRevenue)}
              </span>
            </div>
            <div className={styles['statItem']}>
              <span className={styles['statLabel']}>Total</span>
              <span className={`${styles['statValue']} ${styles['valueTotal']}`}>
                {formatCurrency(data.finances.totalRevenue)}
              </span>
            </div>
          </div>
          <div style={{ height: 300 }}>
            <FinanceHistoryChart history={data.finances.history} />
          </div>
        </div>

        {/* Ticket Volume by Status */}
        <div className={styles['card']}>
          <h2 className={styles['cardTitle']}>Estado de Tickets</h2>
          <div style={{ height: 300 }}>
            <TicketsByStatusChart statusData={statusData} />
          </div>
        </div>

        {/* Top Selling Products */}
        <div className={styles['card']}>
            <h2 className={styles['cardTitle']}>Top Ventas (POS)</h2>
            <div className={styles['tableContainer']} style={{ maxHeight: '300px' }}>
                <table className={styles['table']}>
                  <caption className="sr-only">Top de productos más vendidos en POS</caption>
                    <thead>
                        <tr>
                            <th scope="col">Producto</th>
                            <th scope="col" style={{ textAlign: 'center' }}>Cant.</th>
                            <th scope="col" style={{ textAlign: 'right' }}>Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        {data.inventory.topSelling.length === 0 ? (
                            <tr><td colSpan={3} style={{ textAlign: 'center', color: 'var(--color-text-tertiary)' }}>Sin ventas en este periodo</td></tr>
                        ) : (
                            data.inventory.topSelling.map((p) => (
                                <tr key={p.name}>
                                    <td><strong>{p.name}</strong></td>
                                    <td style={{ textAlign: 'center' }}>{p.quantity}</td>
                                    <td style={{ textAlign: 'right' }}><strong>{formatCurrency(p.total)}</strong></td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </div>

        {/* Inventory Overview */}
        <div className={styles['card']}>
          <h2 className={styles['cardTitle']}>Inventario Global</h2>
          <div className={styles['statGrid']} style={{ height: '100%', alignContent: 'center' }}>
            <div className={styles['statItem']}>
              <span className={styles['statLabel']}>Total Items Únicos</span>
              <span className={styles['statValue']}>{data.inventory.totalItems}</span>
            </div>
            <div className={styles['statItem']}>
              <span className={styles['statLabel']}>Unidades en Stock</span>
              <span className={styles['statValue']}>{data.inventory.totalQuantity}</span>
            </div>
            <div className={styles['statItem']}>
              <span className={styles['statLabel']}>Stock Bajo</span>
              <span className={styles['statValue']}>{data.inventory.lowStockParts}</span>
            </div>
            <div className={styles['statItem']}>
              <span className={styles['statLabel']}>Valor de Inventario</span>
              <span className={styles['statValue']}>{formatCurrency(data.inventory.totalStockValue)}</span>
            </div>
          </div>
        </div>

      </div>

      {/* Technician Productivity */}
      <div className={styles['card']} style={{ marginTop: '1.5rem' }}>
        <h2 className={styles['cardTitle']}>Productividad de Técnicos</h2>
        <div className={styles['tableContainer']}>
          <table className={styles['table']}>
            <caption className="sr-only">Productividad de técnicos</caption>
            <thead>
              <tr>
                <th scope="col">Técnico</th>
                <th scope="col" style={{ textAlign: 'center' }}>Tickets Resueltos</th>
                <th scope="col" style={{ textAlign: 'center' }}>Tickets Activos</th>
                <th scope="col" style={{ textAlign: 'center' }}>Total Asignados</th>
                <th scope="col">Efectividad</th>
              </tr>
            </thead>
            <tbody>
              {data.technicianMetrics.map((tech) => {
                const efficiency = tech.total ? ((tech.closed / tech.total) * 100) : 0;
                return (
                    <tr key={tech.name}>
                    <td><strong>{tech.name}</strong></td>
                    <td style={{ textAlign: 'center' }}>{tech.closed}</td>
                    <td style={{ textAlign: 'center' }}>{tech.active}</td>
                    <td style={{ textAlign: 'center' }}>{tech.total}</td>
                    <td style={{ width: '30%' }}>
                        <div className={styles['progressContainer']}>
                            <div className={styles['progressBar']}>
                                <div className={styles['progressFill']} style={{
                                    width: `${efficiency}%`,
                                    backgroundColor: efficiency > 75 ? 'var(--color-success-500)' : efficiency > 40 ? 'var(--color-warning-500)' : 'var(--color-error-500)'
                                }} />
                            </div>
                            <span style={{ fontSize: '0.8rem', fontWeight: 700, width: '40px' }}>{efficiency.toFixed(0)}%</span>
                        </div>
                    </td>
                    </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
