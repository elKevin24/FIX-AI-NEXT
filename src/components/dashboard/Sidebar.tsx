'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
    Menu,
    X,
    Home,
    Ticket,
    Layers,
    Package,
    Activity,
    FileCode,
    Users,
    ShoppingCart,
    CircleDollarSign,
    Receipt,
    FileSpreadsheet,
    RotateCcw,
    BarChart3,
    UserCog,
    Settings
} from 'lucide-react';
import ThemeSwitcher from '@/components/ui/ThemeSwitcher';
import styles from './Sidebar.module.css';

interface SidebarProps {
    logoutButton: React.ReactNode;
    userRole?: string;
}

const TEMPLATE_MANAGER_ROLES = new Set(['SUPER_ADMIN', 'ADMIN', 'MANAGER']);
const REPORT_VIEWER_ROLES = new Set(['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'VIEWER']);

export default function Sidebar({ logoutButton, userRole }: SidebarProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const pathname = usePathname();
    const toggleButtonRef = useRef<HTMLButtonElement>(null);

    // Track mobile viewport so off-screen drawer can be marked inert & aria-hidden
    useEffect(() => {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
            return;
        }
        const mediaQuery = window.matchMedia('(max-width: 767px)');
        const updateIsMobile = () => setIsMobile(mediaQuery.matches);
        updateIsMobile();
        mediaQuery.addEventListener('change', updateIsMobile);
        return () => mediaQuery.removeEventListener('change', updateIsMobile);
    }, []);

    // Close sidebar when route changes (mobile)
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setIsOpen(false);
    }, [pathname]);

    // Prevent scrolling and handle Escape key when mobile drawer is open
    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
            const handleKeyDown = (event: KeyboardEvent) => {
                if (event.key === 'Escape') {
                    setIsOpen(false);
                    toggleButtonRef.current?.focus();
                }
            };
            document.addEventListener('keydown', handleKeyDown);
            return () => {
                document.body.style.overflow = 'unset';
                document.removeEventListener('keydown', handleKeyDown);
            };
        }

        document.body.style.overflow = 'unset';
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [isOpen]);

    const isActive = (path: string) => {
        if (path === '/dashboard') {
            return pathname === '/dashboard';
        }
        if (path === '/dashboard/tickets') {
            return (
                pathname === '/dashboard/tickets' ||
                (pathname?.startsWith('/dashboard/tickets/') && !pathname.startsWith('/dashboard/tickets/pool'))
            );
        }
        return pathname?.startsWith(path);
    };

    const getLinkClass = (path: string) => {
        return `${styles['navLink']} ${isActive(path) ? styles['active'] : ''}`;
    };

    const getAriaCurrent = (path: string) => (isActive(path) ? 'page' : undefined);

    const canManageTemplates = Boolean(userRole && TEMPLATE_MANAGER_ROLES.has(userRole));
    const canViewReports = !userRole || REPORT_VIEWER_ROLES.has(userRole);
    const isHiddenMobileDrawer = isMobile && !isOpen;

    return (
        <>
            {/* Mobile Toggle Button */}
            <button
                ref={toggleButtonRef}
                type="button"
                className={`${styles['mobileToggle']} ${isOpen ? styles['toggleOpen'] : ''}`}
                onClick={() => setIsOpen(!isOpen)}
                aria-label={isOpen ? 'Cerrar menú' : 'Abrir menú'}
                aria-expanded={isOpen}
                aria-controls="dashboard-sidebar"
            >
                {isOpen ? <X size={24} aria-hidden="true" /> : <Menu size={24} aria-hidden="true" />}
            </button>

            {/* Overlay */}
            <div
                className={`${styles['overlay']} ${isOpen ? styles['open'] : ''}`}
                onClick={() => setIsOpen(false)}
                aria-hidden="true"
            />

            {/* Sidebar */}
            <aside
                id="dashboard-sidebar"
                className={`${styles['sidebar']} ${isOpen ? styles['open'] : ''}`}
                aria-label="Menú de navegación"
                aria-hidden={isHiddenMobileDrawer || undefined}
                inert={isHiddenMobileDrawer || undefined}
            >
                <div className={styles['logo']}>
                    <div className={styles['logoIcon']} aria-hidden="true" />
                    <h2>FIX Workshop</h2>
                </div>
                <nav className={styles['nav']} aria-label="Secciones del panel">
                    {/* Grupo 1: General (3 ítems) */}
                    <div className={styles['navSection']}>
                        <span className={styles['navSectionTitle']}>General</span>
                        <Link href="/dashboard" className={getLinkClass('/dashboard')} aria-current={getAriaCurrent('/dashboard')}>
                            <Home size={18} className={styles['navIcon']} aria-hidden="true" />
                            Inicio
                        </Link>
                        <Link href="/dashboard/tickets" className={getLinkClass('/dashboard/tickets')} aria-current={getAriaCurrent('/dashboard/tickets')}>
                            <Ticket size={18} className={styles['navIcon']} aria-hidden="true" />
                            Tickets
                        </Link>
                        <Link href="/dashboard/tickets/pool" className={getLinkClass('/dashboard/tickets/pool')} aria-current={getAriaCurrent('/dashboard/tickets/pool')}>
                            <Layers size={18} className={styles['navIcon']} aria-hidden="true" />
                            Pool de Tickets
                        </Link>
                    </div>

                    {/* Grupo 2: Taller & Operaciones */}
                    <div className={styles['navSection']}>
                        <span className={styles['navSectionTitle']}>Operaciones</span>
                        <Link href="/dashboard/parts" className={getLinkClass('/dashboard/parts')} aria-current={getAriaCurrent('/dashboard/parts')}>
                            <Package size={18} className={styles['navIcon']} aria-hidden="true" />
                            Repuestos
                        </Link>
                        <Link href="/dashboard/technicians/workload" className={getLinkClass('/dashboard/technicians/workload')} aria-current={getAriaCurrent('/dashboard/technicians/workload')}>
                            <Activity size={18} className={styles['navIcon']} aria-hidden="true" />
                            Carga de Trabajo
                        </Link>
                        {canManageTemplates && (
                            <Link href="/dashboard/settings/service-templates" className={getLinkClass('/dashboard/settings/service-templates')} aria-current={getAriaCurrent('/dashboard/settings/service-templates')}>
                                <FileCode size={18} className={styles['navIcon']} aria-hidden="true" />
                                Plantillas
                            </Link>
                        )}
                        <Link href="/dashboard/customers" className={getLinkClass('/dashboard/customers')} aria-current={getAriaCurrent('/dashboard/customers')}>
                            <Users size={18} className={styles['navIcon']} aria-hidden="true" />
                            Clientes
                        </Link>
                    </div>

                    {/* Grupo 3: Ventas & Punto de Venta (5 ítems) */}
                    <div className={styles['navSection']}>
                        <span className={styles['navSectionTitle']}>Ventas & POS</span>
                        <Link href="/dashboard/pos" className={getLinkClass('/dashboard/pos')} aria-current={getAriaCurrent('/dashboard/pos')}>
                            <ShoppingCart size={18} className={styles['navIcon']} aria-hidden="true" />
                            Punto de Venta
                        </Link>
                        <Link href="/dashboard/cash-register" className={getLinkClass('/dashboard/cash-register')} aria-current={getAriaCurrent('/dashboard/cash-register')}>
                            <CircleDollarSign size={18} className={styles['navIcon']} aria-hidden="true" />
                            Caja
                        </Link>
                        <Link href="/dashboard/invoices" className={getLinkClass('/dashboard/invoices')} aria-current={getAriaCurrent('/dashboard/invoices')}>
                            <Receipt size={18} className={styles['navIcon']} aria-hidden="true" />
                            Facturación
                        </Link>
                        <Link href="/dashboard/pos/quotations" className={getLinkClass('/dashboard/pos/quotations')} aria-current={getAriaCurrent('/dashboard/pos/quotations')}>
                            <FileSpreadsheet size={18} className={styles['navIcon']} aria-hidden="true" />
                            Cotizaciones
                        </Link>
                        <Link href="/dashboard/pos/returns" className={getLinkClass('/dashboard/pos/returns')} aria-current={getAriaCurrent('/dashboard/pos/returns')}>
                            <RotateCcw size={18} className={styles['navIcon']} aria-hidden="true" />
                            Devoluciones
                        </Link>
                    </div>

                    {/* Grupo 4: Administración */}
                    <div className={styles['navSection']}>
                        <span className={styles['navSectionTitle']}>Administración</span>
                        {canViewReports && (
                            <Link href="/dashboard/reports" className={getLinkClass('/dashboard/reports')} aria-current={getAriaCurrent('/dashboard/reports')}>
                                <BarChart3 size={18} className={styles['navIcon']} aria-hidden="true" />
                                Reportes
                            </Link>
                        )}
                        <Link href="/dashboard/users" className={getLinkClass('/dashboard/users')} aria-current={getAriaCurrent('/dashboard/users')}>
                            <UserCog size={18} className={styles['navIcon']} aria-hidden="true" />
                            Usuarios
                        </Link>
                        <Link href="/dashboard/settings" className={getLinkClass('/dashboard/settings')} aria-current={getAriaCurrent('/dashboard/settings')}>
                            <Settings size={18} className={styles['navIcon']} aria-hidden="true" />
                            Configuración
                        </Link>
                    </div>
                </nav>
                <div className={styles['userProfile']}>
                    <div className={styles['themeSwitcherWrapper']} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <ThemeSwitcher placement="up" />
                    </div>
                    {logoutButton}
                </div>
            </aside>
        </>
    );
}
