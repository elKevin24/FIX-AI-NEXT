'use client';

import { useState } from 'react';
import Link from 'next/link';
import { formatDate } from '@/lib/utils';
import styles from './TechnicianCard.module.css';

interface Technician {
  id: string;
  name: string | null;
  email: string;
  status: string;
  statusReason: string | null;
  availableFrom: string | null;
  availableUntil: string | null;
  specializations: string[];
  maxConcurrentTickets: number;
  currentWorkload: number;
  availableSlots: number;
  utilizationPercent: number;
  isAvailable: boolean;
  isFull: boolean;
  ticketsByStatus: {
    OPEN: number;
    IN_PROGRESS: number;
    WAITING_FOR_PARTS: number;
  };
  ticketsByPriority: {
    URGENT: number;
    HIGH: number;
    MEDIUM: number;
    LOW: number;
  };
  tickets: Array<{
    id: string;
    title: string;
    status: string;
    priority: string;
    createdAt: string;
    customer: {
      id: string;
      name: string;
    };
  }>;
}

interface TechnicianCardProps {
  technician: Technician;
  onRefresh: () => void;
}

export function TechnicianCard({ technician, onRefresh }: TechnicianCardProps) {
  const [showTickets, setShowTickets] = useState(false);

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'AVAILABLE':
        return styles['statusAvailable'];
      case 'ON_VACATION':
        return styles['statusVacation'];
      case 'ON_LEAVE':
        return styles['statusLeave'];
      case 'IN_TRAINING':
        return styles['statusTraining'];
      case 'SICK_LEAVE':
        return styles['statusSick'];
      default:
        return styles['statusUnavailable'];
    }
  };

  const getUtilizationClass = () => {
    if (technician.utilizationPercent >= 86) return styles['utilizationHigh'];
    if (technician.utilizationPercent >= 61) return styles['utilizationMedium'];
    return styles['utilizationLow'];
  };

  const formatStatus = (status: string) => {
    const labels: Record<string, string> = {
      AVAILABLE: 'Disponible',
      ON_VACATION: 'Vacaciones',
      ON_LEAVE: 'Permiso',
      IN_TRAINING: 'Capacitación',
      SICK_LEAVE: 'Enfermedad',
      UNAVAILABLE: 'No disponible',
    };
    return labels[status] || status.replace(/_/g, ' ');
  };

  const formatPriority = (priority: string) => {
    const labels: Record<string, string> = {
      URGENT: 'Urgente',
      HIGH: 'Alta',
      MEDIUM: 'Media',
      LOW: 'Baja',
    };
    return labels[priority] || priority;
  };

  return (
    <div className={styles['card']}>
      <div className={styles['header']}>
        <div className={styles['technicianInfo']}>
          <div className={styles['avatar']} aria-hidden="true">
            {(technician.name || technician.email).charAt(0).toUpperCase()}
          </div>
          <div>
            <h3 className={styles['name']}>{technician.name || technician.email}</h3>
            <p className={styles['email']}>{technician.email}</p>
          </div>
        </div>
        <span className={`${styles['statusBadge']} ${getStatusBadgeClass(technician.status)}`}>
          {formatStatus(technician.status)}
        </span>
      </div>

      {technician.status !== 'AVAILABLE' && technician.statusReason && (
        <div className={styles['statusReason']}>
          <span className={styles['reasonIcon']} aria-hidden="true">ℹ️</span>
          <span>{technician.statusReason}</span>
          {technician.availableFrom && (
            <span className={styles['returnDate']}>
              Regresa: {formatDate(technician.availableFrom)}
            </span>
          )}
        </div>
      )}

      <div className={styles['workload']}>
        <div className={styles['workloadHeader']}>
          <span className={styles['workloadLabel']}>Carga de trabajo</span>
          <span className={styles['workloadValue']}>
            {technician.currentWorkload} / {technician.maxConcurrentTickets}
          </span>
        </div>
        <div className={styles['progressBar']} role="progressbar" aria-label={`Carga de trabajo de ${technician.name || technician.email}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={technician.utilizationPercent}>
          <div
            className={`${styles['progressFill']} ${getUtilizationClass()}`}
            style={{ width: `${technician.utilizationPercent}%` }}
          />
        </div>
        <div className={styles['workloadFooter']}>
          <span className={styles['utilizationText']}>
            {technician.utilizationPercent}% ocupado
          </span>
          <span className={styles['slotsText']}>
            {technician.availableSlots} cupo{technician.availableSlots !== 1 ? 's' : ''} disponible{technician.availableSlots !== 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {technician.specializations.length > 0 && (
        <div className={styles['specializations']}>
          <span className={styles['specializationsLabel']}>Especializaciones:</span>
          <div className={styles['specializationTags']}>
            {technician.specializations.map((spec) => (
              <span key={spec} className={styles['specializationTag']}>
                {spec.replace(/_/g, ' ')}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className={styles['ticketBreakdown']}>
        <h4 className={styles['breakdownTitle']}>Tickets por Estado</h4>
        <div className={styles['breakdownGrid']}>
          {technician.ticketsByStatus.OPEN > 0 && (
            <div className={styles['breakdownItem']}>
              <span className={`${styles['breakdownBadge']} ${styles['badgeOpen']}`}>ABIERTO</span>
              <span className={styles['breakdownCount']}>{technician.ticketsByStatus.OPEN}</span>
            </div>
          )}
          {technician.ticketsByStatus.IN_PROGRESS > 0 && (
            <div className={styles['breakdownItem']}>
              <span className={`${styles['breakdownBadge']} ${styles['badgeInProgress']}`}>EN PROGRESO</span>
              <span className={styles['breakdownCount']}>{technician.ticketsByStatus.IN_PROGRESS}</span>
            </div>
          )}
          {technician.ticketsByStatus.WAITING_FOR_PARTS > 0 && (
            <div className={styles['breakdownItem']}>
              <span className={`${styles['breakdownBadge']} ${styles['badgeWaiting']}`}>ESPERANDO</span>
              <span className={styles['breakdownCount']}>{technician.ticketsByStatus.WAITING_FOR_PARTS}</span>
            </div>
          )}
        </div>

        {(technician.ticketsByPriority.URGENT > 0 || technician.ticketsByPriority.HIGH > 0) && (
          <div className={styles['priorityAlert']}>
            {technician.ticketsByPriority.URGENT > 0 && (
              <span className={styles['priorityUrgent']}>
                🔴 {technician.ticketsByPriority.URGENT} urgente{technician.ticketsByPriority.URGENT !== 1 ? 's' : ''}
              </span>
            )}
            {technician.ticketsByPriority.HIGH > 0 && (
              <span className={styles['priorityHigh']}>
                🟡 {technician.ticketsByPriority.HIGH} alta{technician.ticketsByPriority.HIGH !== 1 ? 's' : ''}
              </span>
            )}
          </div>
        )}
      </div>

      <div className={styles['actions']}>
        <button
          type="button"
          onClick={() => setShowTickets(!showTickets)}
          className={styles['actionButton']}
          aria-expanded={showTickets}
          aria-controls={`technician-tickets-${technician.id}`}
        >
          {showTickets ? '▲ Ocultar Tickets' : `▼ Ver Tickets (${technician.tickets.length})`}
        </button>
        <Link
          href={`/dashboard/technicians/${technician.id}/availability`}
          className={`${styles['actionButton']} ${styles['actionLink']}`}
        >
          Disponibilidad
        </Link>
      </div>

      {showTickets && technician.tickets.length > 0 && (
        <div id={`technician-tickets-${technician.id}`} className={styles['ticketsList']}>
          {technician.tickets.map((ticket) => (
            <Link
              key={ticket.id}
              href={`/dashboard/tickets/${ticket.id}`}
              className={styles['ticketItem']}
            >
              <div className={styles['ticketHeader']}>
                <span className={styles['ticketId']}>#{ticket.id.slice(0, 8)}</span>
                <span className={`${styles['ticketPriority']} ${styles[`priority${ticket.priority}`]}`}>
                  {formatPriority(ticket.priority)}
                </span>
              </div>
              <div className={styles['ticketTitle']}>{ticket.title}</div>
              <div className={styles['ticketCustomer']}>{ticket.customer.name}</div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
