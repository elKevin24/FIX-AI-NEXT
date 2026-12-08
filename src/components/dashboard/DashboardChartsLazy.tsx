'use client';

import dynamic from 'next/dynamic';

export const TicketsByStatusChartLazy = dynamic(
  () => import('./TicketsByStatusChart'),
  {
    ssr: false,
    loading: () => <div style={{ width: '100%', height: '300px' }} aria-busy="true" />,
  }
);

export const TechnicianMetricsLazy = dynamic(
  () => import('./TechnicianMetrics'),
  {
    ssr: false,
    loading: () => <div style={{ width: '100%', minHeight: '460px' }} aria-busy="true" />,
  }
);
