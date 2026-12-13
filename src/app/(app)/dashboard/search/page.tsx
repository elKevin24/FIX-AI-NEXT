import { getTenantPrisma } from '@/lib/tenant-prisma';
import { runWithSystemContext } from '@/lib/system-prisma';
import { auth } from '@/auth';
import { isSuperAdmin } from '@/lib/authz';
import { hasPermission } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';
import { redirect } from 'next/navigation';
import styles from '../tickets/tickets.module.css';
import PageHeader from '@/components/PageHeader';
import Link from 'next/link';

export const metadata = {
    title: 'Búsqueda',
    description: 'Busca tickets, clientes y dispositivos en todo el taller.',
};

interface Props {
    searchParams: Promise<{ q?: string }>;
}

export default async function SearchPage({ searchParams }: Props) {
    const params = await searchParams;
    const query = params.q || '';
    const session = await auth();

    const superAdmin = isSuperAdmin(session?.user);
    if (!session?.user || (!superAdmin && !session.user.tenantId)) {
        redirect('/login');
    }

    const canViewAllTickets = superAdmin || hasPermission(session.user.role as UserRole, 'canViewAllTickets');

    // Check if query is a valid UUID
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query);

    const runSearch = async (db: ReturnType<typeof getTenantPrisma>) => {
        const foundTickets = query.length >= 2 ? await db.ticket.findMany({
            where: {
                ...(canViewAllTickets ? {} : { assignedToId: session.user.id }),
                OR: [
                    { title: { contains: query, mode: 'insensitive' } },
                    { description: { contains: query, mode: 'insensitive' } },
                    { ticketNumber: { contains: query, mode: 'insensitive' } },
                    { customer: { name: { contains: query, mode: 'insensitive' } } },
                    ...(isUuid ? [{ id: query }] : []),
                ],
            },
            include: {
                customer: {
                    select: { name: true },
                },
                assignedTo: {
                    select: { name: true },
                },
            },
            orderBy: { updatedAt: 'desc' },
        }) : [];

        const foundCustomers = query.length >= 2 ? await db.customer.findMany({
            where: {
                OR: [
                    { name: { contains: query, mode: 'insensitive' } },
                    { email: { contains: query, mode: 'insensitive' } },
                    { phone: { contains: query, mode: 'insensitive' } },
                ],
            },
            include: {
                _count: {
                    select: { tickets: true },
                },
            },
            orderBy: { createdAt: 'desc' },
        }) : [];

        return { tickets: foundTickets, customers: foundCustomers };
    };

    const { tickets, customers } = superAdmin
        ? await runWithSystemContext(runSearch)
        : await runSearch(getTenantPrisma(session.user.tenantId as string, session.user.id || undefined));

    const getStatusLabel = (status: string) => {
        const labels: Record<string, string> = {
            'OPEN': 'Abierto',
            'IN_PROGRESS': 'En Progreso',
            'WAITING_FOR_PARTS': 'Esperando Repuestos',
            'RESOLVED': 'Resuelto',
            'CLOSED': 'Cerrado',
        };
        return labels[status] || status;
    };

    const totalResults = tickets.length + customers.length;

    return (
        <div className={styles['container']}>
            <PageHeader
                title="Resultados de Búsqueda"
                superAdmin={superAdmin}
            />

            <div style={{ marginBottom: '1.5rem', color: 'var(--color-text-secondary)' }}>
                {query ? (
                    <>
                        Búsqueda: <strong>&quot;{query}&quot;</strong> - {totalResults} resultado(s) encontrado(s)
                    </>
                ) : (
                    'Ingresa un término de búsqueda (mínimo 2 caracteres)'
                )}
            </div>

            {/* Tickets Results */}
            {tickets.length > 0 && (
                <>
                    <h2 style={{ marginBottom: '1rem' }}>Tickets ({tickets.length})</h2>
                    <div className={styles['tableContainer']} style={{ marginBottom: '2rem' }}>
                        <table className={styles['table']}>
                          <caption className="sr-only">Resultados de búsqueda: tickets</caption>
                            <thead>
                                <tr>
                                    <th scope="col">ID</th>
                                    <th scope="col">Título</th>
                                    <th scope="col">Cliente</th>
                                    <th scope="col">Estado</th>
                                    <th scope="col">Asignado a</th>
                                    <th scope="col">Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {tickets.map((ticket: typeof tickets[number]) => (
                                    <tr key={ticket.id}>
                                        <td>{ticket.id.slice(0, 8)}</td>
                                        <td>{ticket.title}</td>
                                        <td>{ticket.customer.name}</td>
                                        <td>
                                            <span className={`${styles['status']} ${styles[ticket.status.toLowerCase()]}`}>
                                                {getStatusLabel(ticket.status)}
                                            </span>
                                        </td>
                                        <td>{ticket.assignedTo?.name || 'Sin asignar'}</td>
                                        <td>
                                            <Link href={`/dashboard/tickets/${ticket.id}`} className={styles['viewLink']}>
                                                Ver
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}

            {/* Customers Results */}
            {customers.length > 0 && (
                <>
                    <h2 style={{ marginBottom: '1rem' }}>Clientes ({customers.length})</h2>
                    <div className={styles['tableContainer']}>
                        <table className={styles['table']}>
                          <caption className="sr-only">Resultados de búsqueda: clientes</caption>
                            <thead>
                                <tr>
                                    <th scope="col">Nombre</th>
                                    <th scope="col">Email</th>
                                    <th scope="col">Teléfono</th>
                                    <th scope="col">Tickets</th>
                                    <th scope="col">Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {customers.map((customer: typeof customers[number]) => (
                                    <tr key={customer.id}>
                                        <td>{customer.name}</td>
                                        <td>{customer.email || '-'}</td>
                                        <td>{customer.phone || '-'}</td>
                                        <td>{customer._count.tickets}</td>
                                        <td>
                                            <Link href={`/dashboard/customers/${customer.id}/edit`} className={styles['viewLink']}>
                                                Ver
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}

            {query.length >= 2 && totalResults === 0 && (
                <div className={styles['tableContainer']} style={{ padding: '3rem', textAlign: 'center' }}>
                    <p style={{ color: 'var(--color-text-secondary)', fontSize: '1.1rem' }}>
                        No se encontraron resultados para &quot;{query}&quot;
                    </p>
                    <p style={{ color: 'var(--color-text-tertiary)', marginTop: '0.5rem' }}>
                        Intenta con otros términos de búsqueda
                    </p>
                </div>
            )}
        </div>
    );
}
