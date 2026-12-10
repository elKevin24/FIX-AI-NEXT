import { auth } from '@/auth';
import { redirect, notFound } from 'next/navigation';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { Badge, Button, Card, CardBody, CardHeader, CardTitle } from '@/components/ui';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import styles from '../customers.module.css';
import type { UserRole } from '@prisma/client';
import { isAdmin } from '@/lib/auth-utils';

interface Props {
    params: Promise<{ id: string }>;
}

const TICKET_STATUS_LABELS: Record<string, string> = {
    OPEN: 'Abierto',
    IN_PROGRESS: 'En Progreso',
    WAITING_FOR_PARTS: 'Esperando Repuestos',
    WAITING_APPROVAL: 'Esperando Aprobación',
    RESOLVED: 'Resuelto',
    CLOSED: 'Cerrado',
    CANCELLED: 'Cancelado',
    REJECTED: 'Rechazado',
};

export default async function CustomerDetailPage({ params }: Props) {
    const { id } = await params;
    const session = await auth();

    if (!session?.user?.tenantId) {
        redirect('/login');
    }

    const tenantId = session.user.tenantId;
    const db = getTenantPrisma(tenantId, session.user.id);

    const customer = await db.customer.findFirst({
        where: { id, tenantId },
        select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            address: true,
            dpi: true,
            nit: true,
            createdAt: true,
            updatedAt: true,
            _count: { select: { tickets: true } },
            tickets: {
                select: { id: true, title: true, status: true, createdAt: true },
                orderBy: { createdAt: 'desc' },
                take: 10,
            },
        },
    });

    if (!customer) {
        notFound();
    }

    const isAdminUser = isAdmin(session.user.role as UserRole);

    const infoRows: Array<{ label: string; value: string }> = [
        { label: 'Nombre', value: customer.name },
        ...(customer.email ? [{ label: 'Email', value: customer.email }] : []),
        ...(customer.phone ? [{ label: 'Teléfono', value: customer.phone }] : []),
        ...(customer.dpi ? [{ label: 'DPI', value: customer.dpi }] : []),
        ...(customer.nit ? [{ label: 'NIT', value: customer.nit }] : []),
        ...(customer.address ? [{ label: 'Dirección', value: customer.address }] : []),
        { label: 'Fecha de registro', value: new Date(customer.createdAt).toLocaleDateString('es-ES') },
    ];

    return (
        <div className={styles['container']}>
            <PageHeader
                title="Detalle de Cliente"
                subtitle={`Información de ${customer.name}`}
                actions={
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                        {isAdminUser && (
                            <Button as={Link} href={`/dashboard/customers/${id}/edit`} variant="secondary" size="sm">
                                Editar Cliente
                            </Button>
                        )}
                        <Button as={Link} href="/dashboard/customers" variant="ghost" size="sm">
                            Volver a Clientes
                        </Button>
                    </div>
                }
            />

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                <Card>
                    <CardHeader>
                        <CardTitle>Información del Cliente</CardTitle>
                    </CardHeader>
                    <CardBody>
                        <dl style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', margin: 0 }}>
                            {infoRows.map((row) => (
                                <div
                                    key={row.label}
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        gap: '1rem',
                                        paddingBottom: '0.5rem',
                                        borderBottom: '1px solid var(--color-border-light)',
                                    }}
                                >
                                    <dt style={{ color: 'var(--color-text-secondary)' }}>{row.label}:</dt>
                                    <dd style={{ margin: 0, fontWeight: 600, color: 'var(--color-text-primary)', textAlign: 'right' }}>
                                        {row.value}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </CardBody>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Estadísticas</CardTitle>
                    </CardHeader>
                    <CardBody>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ color: 'var(--color-text-secondary)' }}>Tickets Totales</span>
                            <strong style={{ fontSize: '1.125rem', color: 'var(--color-text-primary)' }}>
                                {customer._count.tickets}
                            </strong>
                        </div>
                    </CardBody>
                </Card>

                {customer.tickets.length > 0 && (
                    <Card>
                        <CardHeader>
                            <CardTitle>Tickets Recientes</CardTitle>
                        </CardHeader>
                        <CardBody>
                            <div style={{ overflowX: 'auto' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                                    <caption className="sr-only">Tickets recientes del cliente</caption>
                                    <thead>
                                        <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--color-border-medium)' }}>
                                            <th scope="col" style={{ padding: '0.75rem 0.5rem', color: 'var(--color-text-secondary)' }}>#</th>
                                            <th scope="col" style={{ padding: '0.75rem 0.5rem', color: 'var(--color-text-secondary)' }}>Título</th>
                                            <th scope="col" style={{ padding: '0.75rem 0.5rem', color: 'var(--color-text-secondary)' }}>Estado</th>
                                            <th scope="col" style={{ padding: '0.75rem 0.5rem', color: 'var(--color-text-secondary)' }}>Fecha</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {customer.tickets.map((ticket) => (
                                            <tr key={ticket.id} style={{ borderBottom: '1px solid var(--color-border-light)' }}>
                                                <td style={{ padding: '0.75rem 0.5rem', fontFamily: 'monospace' }}>
                                                    <Link href={`/dashboard/tickets/${ticket.id}`} style={{ color: 'var(--color-primary-600)', textDecoration: 'none', fontWeight: 600 }}>
                                                        #{ticket.id.slice(0, 8)}
                                                    </Link>
                                                </td>
                                                <td style={{ padding: '0.75rem 0.5rem', color: 'var(--color-text-primary)' }}>{ticket.title}</td>
                                                <td style={{ padding: '0.75rem 0.5rem' }}>
                                                    <Badge variant="gray" size="sm">
                                                        {TICKET_STATUS_LABELS[ticket.status] || ticket.status.replace(/_/g, ' ')}
                                                    </Badge>
                                                </td>
                                                <td style={{ padding: '0.75rem 0.5rem', color: 'var(--color-text-secondary)' }}>
                                                    {new Date(ticket.createdAt).toLocaleDateString('es-ES')}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </CardBody>
                    </Card>
                )}
            </div>
        </div>
    );
}