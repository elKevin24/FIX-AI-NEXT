import React from 'react';
import {
  Ban,
  CheckCircle2,
  CircleDot,
  Clock,
  Lock,
  Package,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import { Badge, type BadgeProps } from './Badge';
import styles from './StatusBadge.module.css';

export type KnownTicketStatus =
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'WAITING_FOR_PARTS'
  | 'WAITING_APPROVAL'
  | 'RESOLVED'
  | 'CLOSED'
  | 'CANCELLED'
  | 'REJECTED'
  | 'DELETED';

interface StatusConfig {
  variant: NonNullable<BadgeProps['variant']>;
  labels: { es: string; en: string };
  Icon: React.ComponentType<{ size?: number; className?: string; 'aria-hidden'?: boolean }>;
}

const STATUS_MAP: Record<KnownTicketStatus, StatusConfig> = {
  OPEN: {
    variant: 'info',
    labels: { es: 'Abierto', en: 'Open' },
    Icon: CircleDot,
  },
  IN_PROGRESS: {
    variant: 'primary',
    labels: { es: 'En Progreso', en: 'In Progress' },
    Icon: Wrench,
  },
  WAITING_FOR_PARTS: {
    variant: 'warning',
    labels: { es: 'Esperando Repuestos', en: 'Waiting for Parts' },
    Icon: Package,
  },
  WAITING_APPROVAL: {
    variant: 'warning',
    labels: { es: 'Esperando Aprobación', en: 'Waiting Approval' },
    Icon: Clock,
  },
  RESOLVED: {
    variant: 'success',
    labels: { es: 'Resuelto', en: 'Resolved' },
    Icon: CheckCircle2,
  },
  CLOSED: {
    variant: 'gray',
    labels: { es: 'Cerrado', en: 'Closed' },
    Icon: Lock,
  },
  CANCELLED: {
    variant: 'error',
    labels: { es: 'Cancelado', en: 'Cancelled' },
    Icon: Ban,
  },
  REJECTED: {
    variant: 'error',
    labels: { es: 'Rechazado', en: 'Rejected' },
    Icon: XCircle,
  },
  DELETED: {
    variant: 'gray',
    labels: { es: 'Eliminado', en: 'Deleted' },
    Icon: Trash2,
  },
};

export interface StatusBadgeProps {
  status: string;
  label?: string;
  locale?: 'es' | 'en';
  size?: BadgeProps['size'];
  showIcon?: boolean;
  className?: string;
}

export function StatusBadge({
  status,
  label,
  locale = 'es',
  size = 'base',
  showIcon = true,
  className = '',
}: StatusBadgeProps) {
  const normalized = status.toUpperCase() as KnownTicketStatus;
  const config = STATUS_MAP[normalized];
  const variant: NonNullable<BadgeProps['variant']> = config?.variant ?? 'gray';
  const resolvedLabel = label ?? config?.labels[locale] ?? status;
  const Icon = config?.Icon ?? CircleDot;
  const iconSize = size === 'sm' ? 12 : size === 'lg' ? 15 : 13;

  return (
    <Badge
      variant={variant}
      size={size}
      className={`${styles['statusBadge']} ${className}`.trim()}
    >
      {showIcon && <Icon size={iconSize} className={styles['icon']} aria-hidden />}
      <span>{resolvedLabel}</span>
    </Badge>
  );
}

export default StatusBadge;
