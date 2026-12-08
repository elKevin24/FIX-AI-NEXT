import { auth } from '@/auth';
import { redirect, notFound } from 'next/navigation';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { Button } from '@/components/ui';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import styles from '../customers.module.css';
import type { UserRole } from '@prisma/client';
import { isAdmin } from '@/lib/auth-utils';

interface Props {
    params: Promise<{ id: string }>;
}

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

            <div className="space-y-6">
                <div className="bg-card border rounded-xl p-6">
                    <h3 className="text-lg font-semibold mb-4">Información del Cliente</h3>
                    <div className="space-y-3">
                        <div className="flex justify-between">
                            <span className="text-muted-foreground">Nombre:</span>
                            <span className="font-medium">{customer.name}</span>
                        </div>
                        {customer.email && (
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Email:</span>
                                <span className="font-medium">{customer.email}</span>
                            </div>
                        )}
                        {customer.phone && (
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Teléfono:</span>
                                <span className="font-medium">{customer.phone}</span>
                            </div>
                        )}
                        {customer.dpi && (
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">DPI:</span>
                                <span className="font-medium">{customer.dpi}</span>
                            </div>
                        )}
                        {customer.nit && (
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">NIT:</span>
                                <span className="font-medium">{customer.nit}</span>
                            </div>
                        )}
                        {customer.address && (
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Dirección:</span>
                                <span className="font-medium">{customer.address}</span>
                            </div>
                        )}
                        <div className="flex justify-between">
                            <span className="text-muted-foreground">Fecha de registro:</span>
                            <span>{new Date(customer.createdAt).toLocaleDateString('es-ES')}</span>
                        </div>
                    </div>
                </div>

                <div className="bg-card border rounded-xl p-6">
                    <h3 className="text-lg font-semibold mb-4">Estadísticas</h3>
                    <div className="flex justify-between">
                        <span className="text-muted-foreground">Tickets Totales</span>
                        <span className="font-medium">{customer._count.tickets}</span>
                    </div>
                </div>

                {customer.tickets.length > 0 && (
                    <div className="bg-card border rounded-xl p-6">
                        <h3 className="text-lg font-semibold mb-4">Tickets Recientes</h3>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="text-left border-b">
                                        <th className="text-muted-foreground">#</th>
                                        <th className="text-muted-foreground">Título</th>
                                        <th className="text-muted-foreground">Estado</th>
                                        <th className="text-muted-foreground">Fecha</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {customer.tickets.map((ticket) => (
                                        <tr key={ticket.id} className="border-b">
                                            <td className="font-mono">#{ticket.id.slice(0, 8)}</td>
                                            <td>{ticket.title}</td>
                                            <td>
                                                <span className="text-xs px-2 py-1 rounded bg-gray-100 text-gray-700">
                                                    {ticket.status.replace(/_/g, ' ')}
                                                </span>
                                            </td>
                                            <td>{new Date(ticket.createdAt).toLocaleDateString('es-ES')}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}