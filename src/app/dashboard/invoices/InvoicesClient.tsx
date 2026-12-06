'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, Button, PaginationControls } from '@/components/ui';
import ExportButton from '@/components/ui/ExportButton';
import PageHeader from '@/components/PageHeader';
import { useUrlTableState, useDebouncedUrlSearch, useUrlPagination } from '@/hooks/useUrlTableState';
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

interface InvoicesClientProps {
  initialInvoices: Invoice[];
}

export default function InvoicesClient({ initialInvoices }: InvoicesClientProps) {
  const searchId = useId();
  const statusId = useId();
  const { getParam, setParams, sorting, onSortingChange } = useUrlTableState();
  const [searchTerm, setSearchTerm] = useDebouncedUrlSearch('search');
  const [invoices] = useState(initialInvoices);
  const filterStatus = getParam('status', 'all');

  const matchesSearchFilter = (inv: Invoice) => {
    const matchesStatus = filterStatus === 'all' || inv.status === filterStatus;
    const matchesSearch = inv.customerName.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         inv.invoiceNumber.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesSearch;
  };
  const filteredInvoices = invoices.filter(matchesSearchFilter);
  const pagination = useUrlPagination(filteredInvoices.length, 20);
  const paginatedInvoices = filteredInvoices.slice(pagination.startIndex, pagination.endIndex);

  // Estadísticas rápidas
  const stats = {
    total: invoices.reduce((sum, inv) => sum + Number(inv.total), 0),
    paid: invoices.filter(inv => inv.status === 'PAID').reduce((sum, inv) => sum + Number(inv.total), 0),
    pending: invoices.filter(inv => inv.status === 'PENDING').reduce((sum, inv) => sum + Number(inv.total), 0),
    count: invoices.length
  };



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
        <Link href={`/dashboard/invoices/${row.original.id}`}>
          <Button variant="ghost" size="sm">Ver Detalle</Button>
        </Link>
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
          <span className={styles['statValue']}>{formatCurrency(stats.total)}</span>
        </div>
        <div className={styles['statCard']}>
          <span className={styles['statLabel']}>Cobrado</span>
          <span className={`${styles['statValue']} ${styles['valuePaid']}`}>{formatCurrency(stats.paid)}</span>
        </div>
        <div className={styles['statCard']}>
          <span className={styles['statLabel']}>Pendiente</span>
          <span className={`${styles['statValue']} ${styles['valuePending']}`}>{formatCurrency(stats.pending)}</span>
        </div>
        <div className={styles['statCard']}>
          <span className={styles['statLabel']}>Cant. Facturas</span>
          <span className={styles['statValue']}>{stats.count}</span>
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
        data={paginatedInvoices}
        sorting={sorting}
        onSortingChange={onSortingChange}
      />

      {pagination.totalPages > 1 && (
        <PaginationControls
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          hasNextPage={pagination.hasNextPage}
          hasPrevPage={pagination.hasPrevPage}
          totalItems={filteredInvoices.length}
        />
      )}
    </div>
  );
}