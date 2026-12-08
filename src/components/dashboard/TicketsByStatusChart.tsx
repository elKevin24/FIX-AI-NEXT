'use client';

import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from 'recharts';

interface TicketsByStatusData {
    status: string;
    count: number;
}

interface Props {
    data: TicketsByStatusData[];
}

const STATUS_COLORS: Record<string, string> = {
    'OPEN': '#3b82f6',
    'IN_PROGRESS': '#f59e0b',
    'WAITING_FOR_PARTS': '#8b5cf6',
    'RESOLVED': '#10b981',
    'CLOSED': '#6b7280',
    'WAITING_APPROVAL': '#f97316',
    'CANCELLED': '#ef4444',
    'REJECTED': '#dc2626',
    'DELETED': '#374151',
};

const STATUS_LABELS: Record<string, string> = {
    'OPEN': 'Abierto',
    'IN_PROGRESS': 'En Progreso',
    'WAITING_FOR_PARTS': 'Esperando Repuestos',
    'RESOLVED': 'Resuelto',
    'CLOSED': 'Cerrado',
    'WAITING_APPROVAL': 'Esperando Aprobación',
    'CANCELLED': 'Cancelado',
    'REJECTED': 'Rechazado',
    'DELETED': 'Eliminado',
};

export default function TicketsByStatusChart({ data }: Props) {
    const chartData = data.map(item => ({
        name: STATUS_LABELS[item.status] || item.status,
        value: item.count,
        color: STATUS_COLORS[item.status] || '#6b7280',
    }));

    const totalTickets = data.reduce((sum, item) => sum + item.count, 0);

    if (totalTickets === 0) {
        return (
            <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                height: '300px',
                color: 'var(--color-text-secondary)',
                fontSize: '0.875rem'
            }}>
                No hay tickets para mostrar
            </div>
        );
    }

    return (
        <figure style={{ margin: 0 }} aria-label="Distribución de tickets por estado">
            <div style={{ width: '100%', height: '300px' }}>
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={chartData}
                            cx="50%"
                            cy="50%"
                            labelLine={false}
                            label={(entry) => `${entry.name}: ${entry.value}`}
                            outerRadius={80}
                            fill="#3b82f6"
                            dataKey="value"
                        >
                            {chartData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                        </Pie>
                        <Tooltip />
                        <Legend />
                    </PieChart>
                </ResponsiveContainer>
            </div>
            <figcaption className="sr-only">
                Resumen de {totalTickets} tickets distribuidos por estado.
            </figcaption>
            <table className="sr-only">
                <caption>Tickets por estado</caption>
                <thead>
                    <tr>
                        <th scope="col">Estado</th>
                        <th scope="col">Cantidad</th>
                        <th scope="col">Porcentaje</th>
                    </tr>
                </thead>
                <tbody>
                    {chartData.map((row) => (
                        <tr key={row.name}>
                            <td>{row.name}</td>
                            <td>{row.value}</td>
                            <td>{Math.round((row.value / totalTickets) * 100)}%</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </figure>
    );
}
