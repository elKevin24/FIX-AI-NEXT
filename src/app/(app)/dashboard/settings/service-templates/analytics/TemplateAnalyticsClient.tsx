'use client';

import { useState, useTransition } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { getTemplateAnalytics, TemplateAnalytics } from '@/lib/actions/service-template-actions';
import { formatCurrency, formatDate, formatMonthYear } from '@/lib/utils';
import styles from './analytics.module.css';
import PageHeader from '@/components/PageHeader';

const TemplateCategoryPieChart = dynamic(
  () => import('./TemplateAnalyticsCharts').then((m) => m.TemplateCategoryPieChart),
  { ssr: false, loading: () => <div style={{ height: 300 }} aria-busy="true" /> }
);
const TemplateMonthlyTrendChart = dynamic(
  () => import('./TemplateAnalyticsCharts').then((m) => m.TemplateMonthlyTrendChart),
  { ssr: false, loading: () => <div style={{ height: 300 }} aria-busy="true" /> }
);
const TemplateRevenueBarChart = dynamic(
  () => import('./TemplateAnalyticsCharts').then((m) => m.TemplateRevenueBarChart),
  { ssr: false, loading: () => <div style={{ height: 300 }} aria-busy="true" /> }
);

interface Props {
  initialData: TemplateAnalytics;
}

const CATEGORY_LABELS: Record<string, string> = {
  MAINTENANCE: 'Mantenimiento',
  REPAIR: 'Reparación',
  UPGRADE: 'Mejora',
  DIAGNOSTIC: 'Diagnóstico',
  INSTALLATION: 'Instalación',
  CONSULTATION: 'Consulta',
};

const CATEGORY_COLORS: Record<string, string> = {
  MAINTENANCE: 'var(--color-chart-2)',
  REPAIR: 'var(--color-chart-5)',
  UPGRADE: 'var(--color-chart-4)',
  DIAGNOSTIC: 'var(--color-chart-neutral)',
  INSTALLATION: 'var(--color-chart-6)',
  CONSULTATION: 'var(--color-chart-3)',
};

const STATUS_LABELS: Record<string, string> = {
  OPEN: 'Abierto',
  IN_PROGRESS: 'En Progreso',
  WAITING_FOR_PARTS: 'Esperando Repuestos',
  RESOLVED: 'Resuelto',
  CLOSED: 'Cerrado',
  CANCELLED: 'Cancelado',
};

export default function TemplateAnalyticsClient({ initialData }: Props) {
  const [data, setData] = useState(initialData);
  const [isPending, startTransition] = useTransition();

  const today = new Date();
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(today.getDate() - 30);

  const [startDate, setStartDate] = useState(thirtyDaysAgo.toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(today.toISOString().split('T')[0]);

  const handleUpdate = () => {
    startTransition(async () => {
      const newData = await getTemplateAnalytics(new Date(startDate || ''), new Date(endDate || ''));
      setData(newData);
    });
  };



  const formatMonthLabel = (month: string) => {
    const [year = '2026', m = '1'] = (month || '').split('-');
    const date = new Date(parseInt(year), parseInt(m) - 1);
    return formatMonthYear(date);
  };

  // Prepare chart data
  const categoryChartData = data.categoryBreakdown.map((c) => ({
    name: CATEGORY_LABELS[c.category] || c.category,
    tickets: c.ticketCount,
    revenue: c.revenue,
    fill: CATEGORY_COLORS[c.category] || 'var(--color-chart-1)',
  }));

  const trendChartData = data.monthlyTrend.map((m) => ({
    ...m,
    label: formatMonthLabel(m.month),
  }));

  return (
    <div className={styles['container']}>
      {/* Header */}
      <PageHeader
        title="Analytics de Plantillas"
        subtitle="Métricas y estadísticas de uso de tus plantillas de servicio"
        actions={
          <>
            <Link href="/dashboard/settings/service-templates" className={styles['backLink']}>
              ← Volver a Plantillas
            </Link>
            <div className={styles['filters']}>
              <div className={styles['filterGroup']}>
                <label>Desde</label>
                <input
                  type="date"
                  className={styles['input']}
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className={styles['filterGroup']}>
                <label>Hasta</label>
                <input
                  type="date"
                  className={styles['input']}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
              <button
                className={styles['updateButton']}
                onClick={handleUpdate}
                disabled={isPending}
              >
                {isPending ? 'Cargando...' : 'Actualizar'}
              </button>
            </div>
          </>
        }
      />

      {/* Summary Cards */}
      <div className={styles['summaryGrid']}>
        <div className={styles['summaryCard']}>
          <span className={styles['summaryIcon']}>📋</span>
          <div className={styles['summaryContent']}>
            <span className={styles['summaryLabel']}>Total Plantillas</span>
            <span className={styles['summaryValue']}>{data.summary.totalTemplates}</span>
          </div>
        </div>
        <div className={styles['summaryCard']}>
          <span className={styles['summaryIcon']}>✅</span>
          <div className={styles['summaryContent']}>
            <span className={styles['summaryLabel']}>Plantillas Activas</span>
            <span className={styles['summaryValue']}>{data.summary.activeTemplates}</span>
          </div>
        </div>
        <div className={styles['summaryCard']}>
          <span className={styles['summaryIcon']}>🎫</span>
          <div className={styles['summaryContent']}>
            <span className={styles['summaryLabel']}>Tickets Creados</span>
            <span className={styles['summaryValue']}>{data.summary.totalTicketsCreated}</span>
          </div>
        </div>
        <div className={styles['summaryCard']}>
          <span className={styles['summaryIcon']}>💰</span>
          <div className={styles['summaryContent']}>
            <span className={styles['summaryLabel']}>Ingresos (Mano de Obra)</span>
            <span className={`${styles['summaryValue']} ${styles['revenue']}`}>
              {formatCurrency(data.summary.totalRevenueFromTemplates)}
            </span>
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className={styles['chartsGrid']}>
        {/* Category Breakdown */}
        <div className={styles['card']}>
          <h2 className={styles['cardTitle']}>Tickets por Categoría</h2>
          <div className={styles['chartContainer']}>
            {categoryChartData.length > 0 ? (
              <TemplateCategoryPieChart data={categoryChartData} />
            ) : (
              <div className={styles['emptyChart']}>
                <span>Sin datos en este período</span>
              </div>
            )}
          </div>
        </div>

        {/* Monthly Trend */}
        <div className={styles['card']}>
          <h2 className={styles['cardTitle']}>Tendencia Mensual</h2>
          <div className={styles['chartContainer']}>
            {trendChartData.length > 0 ? (
              <TemplateMonthlyTrendChart data={trendChartData} />
            ) : (
              <div className={styles['emptyChart']}>
                <span>Sin datos en este período</span>
              </div>
            )}
          </div>
        </div>

        {/* Revenue by Category */}
        <div className={styles['card']}>
          <h2 className={styles['cardTitle']}>Ingresos por Categoría</h2>
          <div className={styles['chartContainer']}>
            {categoryChartData.length > 0 ? (
              <TemplateRevenueBarChart data={categoryChartData} />
            ) : (
              <div className={styles['emptyChart']}>
                <span>Sin datos en este período</span>
              </div>
            )}
          </div>
        </div>

        {/* Top Templates Table */}
        <div className={styles['card']}>
          <h2 className={styles['cardTitle']}>Plantillas Más Usadas</h2>
          <div className={styles['tableContainer']}>
            <table className={styles['table']}>
              <caption className="sr-only">Plantillas más usadas</caption>
              <thead>
                <tr>
                  <th scope="col">Plantilla</th>
                  <th scope="col" style={{ textAlign: 'center' }}>Tickets</th>
                  <th scope="col" style={{ textAlign: 'right' }}>Ingresos</th>
                  <th scope="col" style={{ textAlign: 'right' }}>Último Uso</th>
                </tr>
              </thead>
              <tbody>
                {data.templateUsage.length === 0 ? (
                  <tr>
                    <td colSpan={4} className={styles['emptyRow']}>
                      Sin datos en este período
                    </td>
                  </tr>
                ) : (
                  data.templateUsage.slice(0, 10).map((t) => (
                    <tr key={t.id}>
                      <td>
                        <div className={styles['templateCell']}>
                          <span
                            className={styles['templateIcon']}
                            style={{ backgroundColor: t.color || 'var(--color-primary-500)' }}
                          >
                            {t.icon || '📋'}
                          </span>
                          <div>
                            <strong>{t.name}</strong>
                            <span className={styles['categoryBadge']}>
                              {CATEGORY_LABELS[t.category] || t.category}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className={styles['ticketBadge']}>{t.ticketCount}</span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <strong>{formatCurrency(t.totalRevenue)}</strong>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {t.lastUsed ? formatDate(t.lastUsed) : '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Recent Activity */}
      <div className={styles['card']} style={{ marginTop: '1.5rem' }}>
        <h2 className={styles['cardTitle']}>Actividad Reciente</h2>
        <div className={styles['tableContainer']}>
          <table className={styles['table']}>
            <caption className="sr-only">Actividad reciente de plantillas</caption>
            <thead>
              <tr>
                <th scope="col">Ticket</th>
                <th scope="col">Plantilla</th>
                <th scope="col">Cliente</th>
                <th scope="col" style={{ textAlign: 'center' }}>Estado</th>
                <th scope="col" style={{ textAlign: 'right' }}>Fecha</th>
              </tr>
            </thead>
            <tbody>
              {data.recentActivity.length === 0 ? (
                <tr>
                  <td colSpan={5} className={styles['emptyRow']}>
                    No hay actividad reciente
                  </td>
                </tr>
              ) : (
                data.recentActivity.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <Link href={`/dashboard/tickets/${a.id}`} className={styles['ticketLink']}>
                        <strong>{a.ticketNumber || a.id.slice(0, 8)}</strong>
                        <span className={styles['ticketTitle']}>{a.title}</span>
                      </Link>
                    </td>
                    <td>
                      <span className={styles['templateName']}>
                        {a.templateIcon} {a.templateName}
                      </span>
                    </td>
                    <td>{a.customerName}</td>
                    <td style={{ textAlign: 'center' }}>
                      <span className={`${styles['statusBadge']} ${styles[`status${a.status}`]}`}>
                        {STATUS_LABELS[a.status] || a.status}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>{formatDate(a.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
