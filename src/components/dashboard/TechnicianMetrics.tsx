'use client';

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

interface TechnicianData {
    name: string;
    email: string;
    completed: number;
    inProgress: number;
    avgDays: number;
}

interface Props {
    data: TechnicianData[];
}

export default function TechnicianMetrics({ data }: Props) {
    if (data.length === 0) {
        return (
            <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                height: '300px',
                color: 'var(--color-text-secondary)',
                fontSize: '0.875rem'
            }}>
                No hay datos de técnicos disponibles
            </div>
        );
    }

    const chartData = data.map(tech => ({
        name: tech.name || tech.email.split('@')[0],
        'Completados': tech.completed,
        'En Progreso': tech.inProgress,
    }));

    return (
        <div>
            <figure style={{ margin: 0 }} aria-label="Productividad de tickets completados y en progreso por técnico">
                <div style={{ width: '100%', height: '300px', marginBottom: '2rem' }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border-light)" />
                            <XAxis
                                dataKey="name"
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: 'var(--color-text-secondary)', fontSize: 12 }}
                                dy={10}
                            />
                            <YAxis
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: 'var(--color-text-secondary)', fontSize: 12 }}
                            />
                            <Tooltip
                                contentStyle={{
                                    borderRadius: '0.5rem',
                                    border: '1px solid var(--color-border-medium)',
                                    backgroundColor: 'var(--color-surface)',
                                    color: 'var(--color-text-primary)',
                                    boxShadow: 'var(--shadow-md)',
                                }}
                            />
                            <Legend wrapperStyle={{ paddingTop: '20px' }} />
                            <Bar dataKey="Completados" fill="var(--color-success-600)" radius={[4, 4, 0, 0]} maxBarSize={50} />
                            <Bar dataKey="En Progreso" fill="var(--color-warning-600)" radius={[4, 4, 0, 0]} maxBarSize={50} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
                <figcaption className="sr-only">
                    Gráfica comparativa de tickets completados y en progreso por técnico. Consulta la tabla detallada debajo para los valores exactos.
                </figcaption>
            </figure>

            <div style={{ overflowX: 'auto' }}>
                <table style={{
                    width: '100%',
                    borderCollapse: 'separate',
                    borderSpacing: 0,
                    fontSize: '0.875rem'
                }}>
                    <caption className="sr-only">Métricas detalladas por técnico</caption>
                    <thead>
                        <tr style={{ backgroundColor: 'var(--color-bg-secondary)' }}>
                            <th scope="col" style={{
                                padding: '0.75rem 1rem',
                                textAlign: 'left',
                                fontWeight: 600,
                                color: 'var(--color-text-secondary)',
                                borderBottom: '1px solid var(--color-border-light)',
                                borderTopLeftRadius: '0.5rem'
                            }}>Técnico</th>
                            <th scope="col" style={{
                                padding: '0.75rem 1rem',
                                textAlign: 'center',
                                fontWeight: 600,
                                color: 'var(--color-text-secondary)',
                                borderBottom: '1px solid var(--color-border-light)'
                            }}>Completados</th>
                            <th scope="col" style={{
                                padding: '0.75rem 1rem',
                                textAlign: 'center',
                                fontWeight: 600,
                                color: 'var(--color-text-secondary)',
                                borderBottom: '1px solid var(--color-border-light)'
                            }}>En Progreso</th>
                            <th scope="col" style={{
                                padding: '0.75rem 1rem',
                                textAlign: 'center',
                                fontWeight: 600,
                                color: 'var(--color-text-secondary)',
                                borderBottom: '1px solid var(--color-border-light)',
                                borderTopRightRadius: '0.5rem'
                            }}>Tiempo Promedio</th>
                        </tr>
                    </thead>
                    <tbody>
                        {data.map((tech) => (
                            <tr key={tech.email}>
                                <td style={{
                                    padding: '0.875rem 1rem',
                                    color: 'var(--color-text-primary)',
                                    borderBottom: '1px solid var(--color-border-light)'
                                }}>
                                    <div>
                                        <div style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>
                                            {tech.name || 'Sin nombre'}
                                        </div>
                                        <div style={{
                                            fontSize: '0.75rem',
                                            color: 'var(--color-text-secondary)'
                                        }}>
                                            {tech.email}
                                        </div>
                                    </div>
                                </td>
                                <td style={{
                                    padding: '0.875rem 1rem',
                                    textAlign: 'center',
                                    color: 'var(--color-success-600)',
                                    fontWeight: 600,
                                    borderBottom: '1px solid var(--color-border-light)'
                                }}>
                                    {tech.completed}
                                </td>
                                <td style={{
                                    padding: '0.875rem 1rem',
                                    textAlign: 'center',
                                    color: 'var(--color-warning-700)',
                                    fontWeight: 600,
                                    borderBottom: '1px solid var(--color-border-light)'
                                }}>
                                    {tech.inProgress}
                                </td>
                                <td style={{
                                    padding: '0.875rem 1rem',
                                    textAlign: 'center',
                                    color: 'var(--color-text-secondary)',
                                    borderBottom: '1px solid var(--color-border-light)'
                                }}>
                                    {tech.avgDays > 0 ? (
                                        <span style={{
                                            padding: '0.25rem 0.5rem',
                                            background: 'var(--color-bg-secondary)',
                                            borderRadius: '9999px',
                                            fontSize: '0.75rem',
                                            color: 'var(--color-text-primary)',
                                        }}>
                                            {tech.avgDays.toFixed(1)} días
                                        </span>
                                    ) : (
                                        <span style={{ color: 'var(--color-text-tertiary)' }}>-</span>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
