'use client';

import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  LineChart,
  Line,
} from 'recharts';
import { formatCurrency } from '@/lib/utils';

interface CategoryChartPoint {
  name: string;
  tickets: number;
  revenue: number;
  fill: string;
}

interface TrendChartPoint {
  label: string;
  ticketCount: number;
  revenue: number;
}

export function TemplateCategoryPieChart({ data }: { data: CategoryChartPoint[] }) {
  return (
    <figure style={{ margin: 0, width: '100%', height: '100%' }} aria-label="Tickets por categoría de plantilla">
      <ResponsiveContainer width="99%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={60}
            outerRadius={100}
            paddingAngle={5}
            dataKey="tickets"
            label={({ name, value }) => `${name}: ${value}`}
            labelLine={false}
          >
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.fill} />
            ))}
          </Pie>
          <Tooltip
            formatter={(value: unknown, name: unknown) => {
              if (name === 'tickets') return [String(value), 'Tickets'];
              return [formatCurrency(Number(value)), 'Ingresos'];
            }}
          />
          <Legend verticalAlign="bottom" height={36} />
        </PieChart>
      </ResponsiveContainer>
      <figcaption className="sr-only">Distribución de tickets generados por categoría de plantilla.</figcaption>
      <table className="sr-only">
        <caption>Tickets e ingresos por categoría</caption>
        <thead>
          <tr>
            <th scope="col">Categoría</th>
            <th scope="col">Tickets</th>
            <th scope="col">Ingresos</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={row.name}>
              <td>{row.name}</td>
              <td>{row.tickets}</td>
              <td>{formatCurrency(row.revenue)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export function TemplateMonthlyTrendChart({ data }: { data: TrendChartPoint[] }) {
  return (
    <figure style={{ margin: 0, width: '100%', height: '100%' }} aria-label="Tendencia mensual de tickets e ingresos">
      <ResponsiveContainer width="99%" height="100%">
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" />
          <YAxis yAxisId="left" />
          <YAxis yAxisId="right" orientation="right" />
          <Tooltip
            formatter={(value: unknown, name: unknown) => {
              if (name === 'ticketCount') return [String(value), 'Tickets'];
              return [formatCurrency(Number(value)), 'Ingresos'];
            }}
          />
          <Legend />
          <Line
            yAxisId="left"
            type="monotone"
            dataKey="ticketCount"
            name="Tickets"
            stroke="var(--color-primary-500)"
            strokeWidth={2}
            dot={{ r: 4 }}
          />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="revenue"
            name="Ingresos"
            stroke="var(--color-success-500)"
            strokeWidth={2}
            dot={{ r: 4 }}
          />
        </LineChart>
      </ResponsiveContainer>
      <figcaption className="sr-only">Tendencia mensual de uso de plantillas e ingresos generados.</figcaption>
      <table className="sr-only">
        <caption>Tendencia mensual por plantilla</caption>
        <thead>
          <tr>
            <th scope="col">Mes</th>
            <th scope="col">Tickets</th>
            <th scope="col">Ingresos</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={row.label}>
              <td>{row.label}</td>
              <td>{row.ticketCount}</td>
              <td>{formatCurrency(row.revenue)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export function TemplateRevenueBarChart({ data }: { data: CategoryChartPoint[] }) {
  return (
    <figure style={{ margin: 0, width: '100%', height: '100%' }} aria-label="Ingresos por categoría de plantilla">
      <ResponsiveContainer width="99%" height="100%">
        <BarChart data={data} layout="vertical">
          <CartesianGrid strokeDasharray="3 3" horizontal={false} />
          <XAxis type="number" tickFormatter={(v) => `Q${v}`} />
          <YAxis dataKey="name" type="category" width={100} />
          <Tooltip formatter={(value) => formatCurrency(Number(value))} />
          <Bar dataKey="revenue" name="Ingresos" radius={[0, 4, 4, 0]}>
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <figcaption className="sr-only">Comparativa de ingresos totales por categoría de plantilla.</figcaption>
      <table className="sr-only">
        <caption>Ingresos por categoría</caption>
        <thead>
          <tr>
            <th scope="col">Categoría</th>
            <th scope="col">Ingresos</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={row.name}>
              <td>{row.name}</td>
              <td>{formatCurrency(row.revenue)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
