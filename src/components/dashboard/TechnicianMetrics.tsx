'use client';

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import styles from './TechnicianMetrics.module.css';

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
            <div className={styles['emptyState']}>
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
            <figure className={styles['figure']} aria-label="Productividad de tickets completados y en progreso por técnico">
                <div className={styles['chartWrapper']}>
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

            <div className={styles['tableWrapper']}>
                <table className={styles['table']}>
                    <caption className="sr-only">Métricas detalladas por técnico</caption>
                    <thead>
                        <tr>
                            <th scope="col">Técnico</th>
                            <th scope="col" className={styles['colCenter']}>Completados</th>
                            <th scope="col" className={styles['colCenter']}>En Progreso</th>
                            <th scope="col" className={styles['colCenter']}>Tiempo Promedio</th>
                        </tr>
                    </thead>
                    <tbody>
                        {data.map((tech) => (
                            <tr key={tech.email}>
                                <td>
                                    <div className={styles['techName']}>
                                        {tech.name || 'Sin nombre'}
                                    </div>
                                    <div className={styles['techEmail']}>
                                        {tech.email}
                                    </div>
                                </td>
                                <td className={styles['completedCell']}>
                                    {tech.completed}
                                </td>
                                <td className={styles['inProgressCell']}>
                                    {tech.inProgress}
                                </td>
                                <td className={styles['avgCell']}>
                                    {tech.avgDays > 0 ? (
                                        <span className={styles['avgChip']}>
                                            {tech.avgDays.toFixed(1)} días
                                        </span>
                                    ) : (
                                        <span className={styles['emptyMetric']}>-</span>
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
