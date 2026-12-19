'use client';

import { useId } from 'react';
import Link from 'next/link';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, Button, PaginationControls } from '@/components/ui';
import ExportButton from '@/components/ui/ExportButton';
import PageHeader from '@/components/PageHeader';
import { useUrlTableState, useDebouncedUrlSearch } from '@/hooks/useUrlTableState';
import type { InvoiceSummaryStats } from '@/lib/actions/invoice-actions';
import styles from './invoices.module.css';
import { formatCurrency } from '@/lib/utils';

interface Invoice {
  id: string;
  invoiceNumber: string;
  createdAt: Date;
  customerName: string;
  customerNIT: string | null;
  status: string;
  total: number | string;
  ticket?: {
    ticketNumber?: string | null;
    deviceType?: string | null;
    deviceModel?: string | null;
  } | null;
}

interface PaginationMeta {
  currentPage: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
  totalItems: number;
}

interface InvoicesClientProps {
  invoices: Invoice[];
  pagination: PaginationMeta;
  summaryStats: InvoiceSummaryStats;
}

export default function InvoicesClient({ invoices, pagination, summaryStats }: InvoicesClientProps) {
  const searchId = useId();
  const statusId = useId();
  const { getParam, setParams, sorting, onSortingChange } = useUrlTableState();
  const [searchTerm, setSearchTerm] = useDebouncedUrlSearch('search');
  const filterStatus = getParam('status', 'all');



  const getStatusBadge = (status: string) => {
    const variants: Record<string, 'success' | 'warning' | 'error' | 'gray'> = {
      PAID: 'success',
      PENDING: 'warning',
      CANCELLED: 'error',
      OVERDUE: 'error',
      DRAFT: 'gray'
    };
    const labels: Record<string, string> = {
      PAID: 'Pagado',
      PENDING: 'Pendiente',
      CANCELLED: 'Cancelado',
      OVERDUE: 'Vencido',
      DRAFT: 'Borrador'
    };
    return <Badge variant={variants[status] || 'gray'}>{labels[status] || status}</Badge>;
  };

  const columns: ColumnDef<Invoice>[] = [
    {
      accessorKey: 'invoiceNumber',
      header: 'No. Factura',
      cell: ({ row }) => <span className={styles['invoiceNumberCell']}>{row.original.invoiceNumber}</span>,
    },
    {
      accessorKey: 'createdAt',
      header: 'Fecha',
      cell: ({ row }) => new Date(row.original.createdAt).toLocaleDateString(),
    },
    {
      accessorKey: 'customerName',
      header: 'Cliente',
      cell: ({ row }) => (
        <div className={styles['customerCell']}>
          <span className={styles['customerName']}>{row.original.customerName}</span>
          <span className={styles['customerNIT']}>NIT: {row.original.customerNIT || 'C/F'}</span>
        </div>
      ),
    },
    {
      id: 'ticket',
      header: 'Ticket',
      cell: ({ row }) => row.original.ticket ? (
        <div className={styles['ticketCell']}>
          <span>#{row.original.ticket.ticketNumber}</span>
          <span>{row.original.ticket.deviceType} {row.original.ticket.deviceModel}</span>
        </div>
      ) : <span className={styles['noTicketText']}>-</span>,
    },
    {
      accessorKey: 'status',
      header: 'Estado',
      cell: ({ row }) => getStatusBadge(row.original.status),
    },
    {
      accessorKey: 'total',
      header: 'Total',
      cell: ({ row }) => <span className={styles['invoiceNumberCell']}>{formatCurrency(Number(row.original.total))}</span>,
    },
    {
      id: 'actions',
      header: 'Acciones',
      cell: ({ row }) => (
        <Button as={Link} href={`/dashboard/invoices/${row.original.id}`} variant="ghost" size="sm">
          Ver Detalle
        </Button>
      ),
    },
  ];

  return (
    <div className={styles['container']}>
      <PageHeader
        title="Facturación"
        subtitle="Consulta y gestiona las facturas generadas a partir de tickets."
        actions={<ExportButton type="invoices" />}
      />

      <section className={styles['statsGrid']}>
        <div className={styles['statCard']}>
          <span className={styles['statLabel']}>Total Facturado</span>
          <span className={styles['statValue']}>{formatCurrency(summaryStats.total)}</span>
        </div>
        <div className={styles['statCard']}>
          <span className={styles['statLabel']}>Cobrado</span>
          <span className={`${styles['statValue']} ${styles['valuePaid']}`}>{formatCurrency(summaryStats.paid)}</span>
        </div>
        <div className={styles['statCard']}>
          <span className={styles['statLabel']}>Pendiente</span>
          <span className={`${styles['statValue']} ${styles['valuePending']}`}>{formatCurrency(summaryStats.pending)}</span>
        </div>
        <div className={styles['statCard']}>
          <span className={styles['statLabel']}>Cant. Facturas</span>
          <span className={styles['statValue']}>{summaryStats.count}</span>
        </div>
      </section>

      <div className={styles['filters']}>
        <div className={styles['filterGroup']}>
          <label htmlFor={searchId}>Buscar</label>
          <input 
            id={searchId}
            type="text" 
            placeholder="No. Factura o Cliente..." 
            className={styles['input']}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className={styles['filterGroup']}>
          <label htmlFor={statusId}>Estado</label>
          <select 
            id={statusId}
            className={styles['select']}
            value={filterStatus}
            onChange={(e) => setParams({ status: e.target.value === 'all' ? null : e.target.value, page: null })}
          >
            <option value="all">Todos los estados</option>
            <option value="PAID">Pagados</option>
            <option value="PENDING">Pendientes</option>
            <option value="CANCELLED">Cancelados</option>
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={invoices}
        sorting={sorting}
        onSortingChange={onSortingChange}
        manualSorting
      />

      {pagination.totalPages > 1 && (
        <PaginationControls
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          hasNextPage={pagination.hasNextPage}
          hasPrevPage={pagination.hasPrevPage}
          totalItems={pagination.totalItems}
        />
      )}
    </div>
  );
}