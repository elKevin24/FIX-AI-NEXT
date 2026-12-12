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
    'OPEN': 'var(--color-chart-1)',
    'IN_PROGRESS': 'var(--color-chart-3)',
    'WAITING_FOR_PARTS': 'var(--color-chart-4)',
    'RESOLVED': 'var(--color-chart-2)',
    'CLOSED': 'var(--color-chart-neutral)',
    'WAITING_APPROVAL': 'var(--color-accent-500)',
    'CANCELLED': 'var(--color-chart-5)',
    'REJECTED': 'var(--color-error-600)',
    'DELETED': 'var(--color-gray-600)',
};

const CHART_TOOLTIP_STYLE = {
    backgroundColor: 'var(--color-chart-tooltip-bg)',
    borderColor: 'var(--color-chart-tooltip-border)',
    color: 'var(--color-chart-tooltip-text)',
    borderRadius: 'var(--radius-base)',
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
        color: STATUS_COLORS[item.status] || 'var(--color-chart-neutral)',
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
                            fill="var(--color-chart-1)"
                            dataKey="value"
                        >
                            {chartData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                        </Pie>
                        <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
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
