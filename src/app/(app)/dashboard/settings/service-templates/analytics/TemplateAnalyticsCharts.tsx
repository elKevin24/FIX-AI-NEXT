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

const CHART_TOOLTIP_STYLE = {
  backgroundColor: 'var(--color-chart-tooltip-bg)',
  borderColor: 'var(--color-chart-tooltip-border)',
  color: 'var(--color-chart-tooltip-text)',
  borderRadius: 'var(--radius-base)',
};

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
            contentStyle={CHART_TOOLTIP_STYLE}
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
          <CartesianGrid stroke="var(--color-chart-grid)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" stroke="var(--color-chart-axis)" tick={{ fill: 'var(--color-chart-axis)', fontSize: 12 }} />
          <YAxis yAxisId="left" stroke="var(--color-chart-axis)" tick={{ fill: 'var(--color-chart-axis)', fontSize: 12 }} />
          <YAxis yAxisId="right" orientation="right" stroke="var(--color-chart-axis)" tick={{ fill: 'var(--color-chart-axis)', fontSize: 12 }} />
          <Tooltip
            contentStyle={CHART_TOOLTIP_STYLE}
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
            stroke="var(--color-chart-1)"
            strokeWidth={2}
            dot={{ r: 4 }}
          />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="revenue"
            name="Ingresos"
            stroke="var(--color-chart-2)"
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
          <CartesianGrid stroke="var(--color-chart-grid)" strokeDasharray="3 3" horizontal={false} />
          <XAxis type="number" stroke="var(--color-chart-axis)" tick={{ fill: 'var(--color-chart-axis)', fontSize: 12 }} tickFormatter={(v) => `Q${v}`} />
          <YAxis dataKey="name" type="category" width={100} stroke="var(--color-chart-axis)" tick={{ fill: 'var(--color-chart-axis)', fontSize: 12 }} />
          <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(value) => formatCurrency(Number(value))} />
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
