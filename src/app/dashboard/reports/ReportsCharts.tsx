'use client';

import {
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line
} from 'recharts';
import { formatCurrency, formatDayMonth, formatLongDate } from '@/lib/utils';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#6366f1'];

interface FinancePoint {
  date: string;
  invoice: number;
  pos: number;
}

interface StatusPoint {
  name: string;
  value: number;
}

export function FinanceHistoryChart({ history }: { history: FinancePoint[] }) {
  return (
    <figure style={{ margin: 0, width: '100%', height: '100%' }} aria-label="Evolución histórica de facturación y ventas POS">
      <ResponsiveContainer width="99%" height="100%">
        <LineChart data={history}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis
              dataKey="date"
              tickFormatter={(date) => formatDayMonth(date)}
          />
          <YAxis />
          <Tooltip
              formatter={(value: unknown) => formatCurrency(Number(value))}
              labelFormatter={(date: unknown) => (date ? formatLongDate(String(date)) : '')}
          />
          <Legend />
          <Line type="monotone" dataKey="invoice" name="Facturación" stroke="var(--color-primary-500)" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="pos" name="Ventas POS" stroke="var(--color-secondary-500)" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
      <figcaption className="sr-only">
        Comparación temporal entre ingresos por facturación y ventas POS.
      </figcaption>
      <table className="sr-only">
        <caption>Historial financiero por fecha</caption>
        <thead>
          <tr>
            <th scope="col">Fecha</th>
            <th scope="col">Facturación</th>
            <th scope="col">Ventas POS</th>
          </tr>
        </thead>
        <tbody>
          {history.map((point) => (
            <tr key={point.date}>
              <td>{formatLongDate(point.date)}</td>
              <td>{formatCurrency(point.invoice)}</td>
              <td>{formatCurrency(point.pos)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export function TicketsByStatusChart({ statusData }: { statusData: StatusPoint[] }) {
  return (
    <figure style={{ margin: 0, width: '100%', height: '100%' }} aria-label="Distribución de tickets por estado">
      <ResponsiveContainer width="99%" height="100%">
        <PieChart>
          <Pie
            data={statusData}
            cx="50%"
            cy="50%"
            innerRadius={60}
            outerRadius={100}
            paddingAngle={5}
            dataKey="value"
          >
            {statusData.map((entry, index) => (
              <Cell key={`cell-${entry.name}-${index}`} fill={COLORS[index % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip />
          <Legend verticalAlign="bottom" height={36} />
        </PieChart>
      </ResponsiveContainer>
      <figcaption className="sr-only">Distribución de tickets por estado en el rango seleccionado.</figcaption>
      <table className="sr-only">
        <caption>Resumen de tickets por estado</caption>
        <thead>
          <tr>
            <th scope="col">Estado</th>
            <th scope="col">Cantidad</th>
          </tr>
        </thead>
        <tbody>
          {statusData.map((row) => (
            <tr key={row.name}>
              <td>{row.name}</td>
              <td>{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
