'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { updateLocalePreference } from '@/lib/actions/locale-actions';
import type { SupportedLocale } from '@/lib/locale';

export type { SupportedLocale };

const DICTIONARIES: Record<SupportedLocale, Record<string, string>> = {
  es: {
    'nav.changePassword': 'Cambiar contraseña',
    'nav.language': 'Idioma',
    'nav.openMenu': 'Abrir menú',
    'nav.closeMenu': 'Cerrar menú',
    'nav.navigationMenu': 'Menú de navegación',
    'nav.dashboardSections': 'Secciones del panel',
    'nav.expandSidebar': 'Expandir menú lateral',
    'nav.collapseSidebar': 'Colapsar menú lateral',
    'nav.expandMenu': 'Expandir menú',
    'nav.collapseMenu': 'Colapsar menú',
    'nav.section.general': 'General',
    'nav.section.operations': 'Operaciones',
    'nav.section.sales': 'Ventas & POS',
    'nav.section.admin': 'Administración',
    'nav.home': 'Inicio',
    'nav.dashboard': 'Panel Principal',
    'nav.tickets': 'Tickets',
    'nav.ticketPool': 'Pool de Tickets',
    'nav.parts': 'Repuestos',
    'nav.workload': 'Carga de Trabajo',
    'nav.templates': 'Plantillas',
    'nav.customers': 'Clientes',
    'nav.purchaseOrders': 'Órdenes de Compra',
    'nav.pos': 'Punto de Venta',
    'nav.cashRegister': 'Caja',
    'nav.invoices': 'Facturación',
    'nav.quotations': 'Cotizaciones',
    'nav.returns': 'Devoluciones',
    'nav.reports': 'Reportes',
    'nav.users': 'Usuarios',
    'nav.audit': 'Auditoría',
    'nav.settings': 'Configuración',
    'po.newTitle': 'Nueva Orden de Compra',
    'po.addItem': '+ Ítem',
    'po.supplier': 'Proveedor',
    'po.supplierPlaceholder': 'Ej. Distribuidora Electrónica',
    'po.partsHeader': 'Repuestos (Cant. / Costo U.)',
    'po.total': 'Total',
    'po.saving': 'Guardando...',
    'po.createBtn': 'Crear Orden',
    'po.historyTitle': 'Historial de Órdenes',
    'po.colSupplier': 'Proveedor',
    'po.colDate': 'Fecha',
    'po.colStatus': 'Estado',
    'po.colItems': 'Ítems',
    'po.colTotal': 'Total',
    'po.colAction': 'Acción',
    'po.empty': 'Sin órdenes de compra registradas.',
    'po.receiveBtn': 'Recibir',
    'po.cancelBtn': 'Cancelar',
    'po.status.PENDING': 'Pendiente',
    'po.status.RECEIVED': 'Recibida',
    'po.status.CANCELLED': 'Cancelada',
    'audit.presenceTitle': 'Presencia en Tiempo Real',
    'audit.presenceEmpty': 'Sin actividad de presencia reciente.',
    'audit.sessionsTitle': 'Sesiones Activas',
    'audit.sessionsEmpty': 'No hay sesiones activas registradas.',
    'audit.revokeBtn': 'Revocar',
    'tech.specializationsTitle': 'Especializaciones Técnicas',
    'tech.spec.LAPTOPS': 'Laptops',
    'tech.spec.DESKTOPS': 'PCs de Escritorio',
    'tech.spec.PRINTERS': 'Impresoras',
    'tech.spec.NETWORKING': 'Redes',
    'tech.spec.MOBILE_DEVICES': 'Dispositivos Móviles',
    'tech.spec.SERVERS': 'Servidores',
    'tech.spec.PERIPHERALS': 'Periféricos',
    'tech.spec.SOFTWARE': 'Software & OS',
    'tech.spec.GENERAL': 'Electrónica General',
    'common.save': 'Guardar',
    'common.cancel': 'Cancelar',
    'common.search': 'Buscar',
  },
  en: {
    'nav.changePassword': 'Change password',
    'nav.language': 'Language',
    'nav.openMenu': 'Open menu',
    'nav.closeMenu': 'Close menu',
    'nav.navigationMenu': 'Navigation menu',
    'nav.dashboardSections': 'Dashboard sections',
    'nav.expandSidebar': 'Expand sidebar',
    'nav.collapseSidebar': 'Collapse sidebar',
    'nav.expandMenu': 'Expand menu',
    'nav.collapseMenu': 'Collapse menu',
    'nav.section.general': 'General',
    'nav.section.operations': 'Operations',
    'nav.section.sales': 'Sales & POS',
    'nav.section.admin': 'Administration',
    'nav.home': 'Home',
    'nav.dashboard': 'Dashboard',
    'nav.tickets': 'Tickets',
    'nav.ticketPool': 'Ticket Pool',
    'nav.parts': 'Parts',
    'nav.workload': 'Workload',
    'nav.templates': 'Templates',
    'nav.customers': 'Customers',
    'nav.purchaseOrders': 'Purchase Orders',
    'nav.pos': 'Point of Sale',
    'nav.cashRegister': 'Cash Register',
    'nav.invoices': 'Billing',
    'nav.quotations': 'Quotations',
    'nav.returns': 'Returns',
    'nav.reports': 'Reports',
    'nav.users': 'Users',
    'nav.audit': 'Audit Logs',
    'nav.settings': 'Settings',
    'po.newTitle': 'New Purchase Order',
    'po.addItem': '+ Item',
    'po.supplier': 'Supplier',
    'po.supplierPlaceholder': 'e.g. Electronic Parts Co',
    'po.partsHeader': 'Parts (Qty / Unit Cost)',
    'po.total': 'Total',
    'po.saving': 'Saving...',
    'po.createBtn': 'Create Order',
    'po.historyTitle': 'Order History',
    'po.colSupplier': 'Supplier',
    'po.colDate': 'Date',
    'po.colStatus': 'Status',
    'po.colItems': 'Items',
    'po.colTotal': 'Total',
    'po.colAction': 'Action',
    'po.empty': 'No purchase orders recorded yet.',
    'po.receiveBtn': 'Receive',
    'po.cancelBtn': 'Cancel',
    'po.status.PENDING': 'Pending',
    'po.status.RECEIVED': 'Received',
    'po.status.CANCELLED': 'Cancelled',
    'audit.presenceTitle': 'Real-Time Presence',
    'audit.presenceEmpty': 'No recent presence activity.',
    'audit.sessionsTitle': 'Active Sessions',
    'audit.sessionsEmpty': 'No active sessions recorded.',
    'audit.revokeBtn': 'Revoke',
    'tech.specializationsTitle': 'Technical Specializations',
    'tech.spec.LAPTOPS': 'Laptops',
    'tech.spec.DESKTOPS': 'Desktop PCs',
    'tech.spec.PRINTERS': 'Printers',
    'tech.spec.NETWORKING': 'Networking',
    'tech.spec.MOBILE_DEVICES': 'Mobile Devices',
    'tech.spec.SERVERS': 'Servers',
    'tech.spec.PERIPHERALS': 'Peripherals',
    'tech.spec.SOFTWARE': 'Software & OS',
    'tech.spec.GENERAL': 'General Electronics',
    'common.save': 'Save',
    'common.cancel': 'Cancel',
    'common.search': 'Search',
  },
};

interface LocaleContextValue {
  locale: SupportedLocale;
  setLocale: (next: SupportedLocale) => void;
  t: (key: string, fallback?: string) => string;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: 'es',
  setLocale: () => undefined,
  t: (key, fallback) => DICTIONARIES.es[key] || fallback || key,
});

const STORAGE_KEY = 'NEXT_LOCALE';

interface LocaleProviderProps {
  children: React.ReactNode;
  /** Idioma resuelto en el servidor (cookie → usuario → taller → 'es'). */
  initialLocale?: SupportedLocale;
}

export function LocaleProvider({ children, initialLocale }: LocaleProviderProps) {
  const [locale, setLocaleState] = useState<SupportedLocale>(() => {
    // El servidor ya resolvió la preferencia efectiva (cookie/BD); evita
    // parpadeos e inconsistencias de hidratación cuando viene informada.
    if (initialLocale) {
      return initialLocale;
    }
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved === 'en' || saved === 'es') {
          return saved;
        }
      } catch {
        // Ignore storage access errors
      }
    }
    return 'es';
  });

  useEffect(() => {
    try {
      document.documentElement.lang = locale;
    } catch {
      // Ignore DOM access errors
    }
  }, [locale]);

  const setLocale = useCallback((next: SupportedLocale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
      document.cookie = `${STORAGE_KEY}=${next}; path=/; max-age=31536000; SameSite=Lax`;
      document.documentElement.lang = next;
    } catch {
      // Ignore storage/cookie errors
    }

    // Persistencia remota fire-and-forget: la action exige sesión con
    // tenantId y nunca debe romper el cambio de idioma local.
    try {
      void Promise.resolve(updateLocalePreference(next)).catch(() => {
        // Sin sesión, sin red o error de BD: la preferencia local sigue vigente.
      });
    } catch {
      // Ignore synchronous invocation errors.
    }
  }, []);

  const t = useCallback(
    (key: string, fallback?: string) => {
      return DICTIONARIES[locale][key] ?? DICTIONARIES.es[key] ?? fallback ?? key;
    },
    [locale]
  );

  return (
    <LocaleContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}
