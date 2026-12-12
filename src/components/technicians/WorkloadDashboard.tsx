'use client';

import { useEffect, useState, useCallback } from 'react';
import { Button } from '@/components/ui';
import PageHeader from '@/components/PageHeader';
import styles from './WorkloadDashboard.module.css';
import { TechnicianCard } from './TechnicianCard';
import { WorkloadSummary } from './WorkloadSummary';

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

interface WorkloadData {
  technicians: Technician[];
  summary: {
    totalTechnicians: number;
    availableTechnicians: number;
    fullyBookedTechnicians: number;
    unavailableTechnicians: number;
    totalCapacity: number;
    totalAssigned: number;
    totalAvailableSlots: number;
    overallUtilization: number;
    unassignedTickets: number;
    unassignedOldTickets: number;
  };
}

export function WorkloadDashboard() {
  const [data, setData] = useState<WorkloadData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'name' | 'workload' | 'utilization'>('utilization');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  const fetchWorkload = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/technicians/workload');
      if (!res.ok) throw new Error('No se pudieron cargar los datos de carga de trabajo');
      const workloadData = await res.json();
      setData(workloadData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ocurrió un error inesperado');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    fetch('/api/technicians/workload')
      .then((res) => {
        if (!res.ok) throw new Error('No se pudieron cargar los datos de carga de trabajo');
        return res.json();
      })
      .then((workloadData) => {
        if (!ignore) {
          setData(workloadData);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!ignore) {
          setError(err instanceof Error ? err.message : 'Ocurrió un error inesperado');
          setLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, []);

  if (loading) {
    return (
      <div className={styles['container']}>
        <div className={styles['loading']} role="status" aria-live="polite">
          <div className={styles['spinner']} aria-hidden="true"></div>
          <p>Cargando carga de trabajo...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles['container']}>
        <div className={styles['error']} role="alert">
          <p>Error: {error}</p>
          <Button type="button" variant="danger" onClick={fetchWorkload}>
            Reintentar
          </Button>
        </div>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  // Filter technicians
  let filteredTechnicians = [...data.technicians];
  if (filterStatus !== 'all') {
    if (filterStatus === 'available') {
      filteredTechnicians = filteredTechnicians.filter(t => t.isAvailable);
    } else if (filterStatus === 'full') {
      filteredTechnicians = filteredTechnicians.filter(t => t.isFull);
    } else if (filterStatus === 'unavailable') {
      filteredTechnicians = filteredTechnicians.filter(t => t.status !== 'AVAILABLE');
    }
  }

  // Sort technicians
  filteredTechnicians.sort((a, b) => {
    switch (sortBy) {
      case 'name':
        return (a.name || a.email).localeCompare(b.name || b.email);
      case 'workload':
        return b.currentWorkload - a.currentWorkload;
      case 'utilization':
        return b.utilizationPercent - a.utilizationPercent;
      default:
        return 0;
    }
  });

  return (
    <div className={styles['container']}>
      <PageHeader
        title="Carga de Trabajo de Técnicos"
        subtitle="Monitorea y gestiona la capacidad, disponibilidad y asignaciones del equipo técnico"
        actions={
          <Button type="button" variant="secondary" onClick={fetchWorkload}>
            Actualizar
          </Button>
        }
      />

      <WorkloadSummary summary={data.summary} />

      <div className={styles['controls']}>
        <div className={styles['filterGroup']}>
          <label htmlFor="workload-status-filter">Filtrar:</label>
          <select
            id="workload-status-filter"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className={styles['select']}
            aria-label="Filtrar técnicos por disponibilidad"
          >
            <option value="all">Todos los técnicos</option>
            <option value="available">Solo disponibles</option>
            <option value="full">Capacidad completa</option>
            <option value="unavailable">No disponibles</option>
          </select>
        </div>

        <div className={styles['filterGroup']}>
          <label htmlFor="workload-sort">Ordenar por:</label>
          <select
            id="workload-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className={styles['select']}
            aria-label="Ordenar técnicos"
          >
            <option value="utilization">Utilización</option>
            <option value="workload">Carga actual</option>
            <option value="name">Nombre</option>
          </select>
        </div>
      </div>

      <div className={styles['techniciansGrid']}>
        {filteredTechnicians.length === 0 ? (
          <div className={styles['emptyState']}>
            <p>No se encontraron técnicos con los filtros seleccionados.</p>
          </div>
        ) : (
          filteredTechnicians.map((technician) => (
            <TechnicianCard
              key={technician.id}
              technician={technician}
              onRefresh={fetchWorkload}
            />
          ))
        )}
      </div>
    </div>
  );
}
