'use client';

import { useState, useEffect } from 'react';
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
    Settings,
    PanelLeftClose,
    PanelLeftOpen
} from 'lucide-react';
import ThemeSwitcher from '@/components/ui/ThemeSwitcher';
import styles from './Sidebar.module.css';

interface SidebarProps {
    logoutButton: React.ReactNode;
    userRole?: string;
}

export default function Sidebar({ logoutButton, userRole }: SidebarProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [isCollapsed, setIsCollapsed] = useState(false);
    const pathname = usePathname();

    // Restore desktop collapsed preference
    useEffect(() => {
        try {
            const saved = localStorage.getItem('fix-sidebar-collapsed');
            if (saved === 'true') {
                // eslint-disable-next-line react-hooks/set-state-in-effect
                setIsCollapsed(true);
            }
        } catch {
            // Ignore storage errors
        }
    }, []);

    const toggleCollapse = () => {
        setIsCollapsed((prev) => {
            const next = !prev;
            try {
                localStorage.setItem('fix-sidebar-collapsed', String(next));
            } catch {
                // Ignore storage errors
            }
            return next;
        });
    };

    // Close sidebar when route changes (mobile)
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setIsOpen(false);
    }, [pathname]);

    // Prevent scrolling when sidebar is open on mobile
    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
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

    return (
        <>
            {/* Mobile Toggle Button */}
            <button
                className={`${styles['mobileToggle']} ${isOpen ? styles['toggleOpen'] : ''}`}
                onClick={() => setIsOpen(!isOpen)}
                aria-label={isOpen ? "Cerrar menú" : "Abrir menú"}
            >
                {isOpen ? <X size={24} aria-hidden="true" /> : <Menu size={24} aria-hidden="true" />}
            </button>

            {/* Overlay */}
            <div
                className={`${styles['overlay']} ${isOpen ? styles['open'] : ''}`}
                onClick={() => setIsOpen(false)}
            />

            {/* Sidebar */}
            <aside
                className={`${styles['sidebar']} ${isOpen ? styles['open'] : ''} ${isCollapsed ? styles['collapsed'] : ''}`}
                aria-label="Menú de navegación"
            >
                <div className={styles['logo']}>
                    <div className={styles['logoBrand']}>
                        <div className={styles['logoIcon']} />
                        <h2 className={styles['logoText']}>FIX-AI</h2>
                    </div>
                    <button
                        type="button"
                        onClick={toggleCollapse}
                        className={styles['desktopToggle']}
                        aria-label={isCollapsed ? 'Expandir menú lateral' : 'Colapsar menú lateral'}
                        title={isCollapsed ? 'Expandir menú' : 'Colapsar menú'}
                    >
                        {isCollapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
                    </button>
                </div>
                <nav className={styles['nav']}>
                    {/* Grupo 1: General (3 ítems) */}
                    <div className={styles['navSection']}>
                        <span className={styles['navSectionTitle']}>General</span>
                        <Link href="/dashboard" className={getLinkClass('/dashboard')} title="Inicio">
                            <Home size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>Inicio</span>
                        </Link>
                        <Link href="/dashboard/tickets" className={getLinkClass('/dashboard/tickets')} title="Tickets">
                            <Ticket size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>Tickets</span>
                        </Link>
                        <Link href="/dashboard/tickets/pool" className={getLinkClass('/dashboard/tickets/pool')} title="Pool de Tickets">
                            <Layers size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>Pool de Tickets</span>
                        </Link>
                    </div>

                    {/* Grupo 2: Taller & Operaciones (4 ítems) */}
                    <div className={styles['navSection']}>
                        <span className={styles['navSectionTitle']}>Operaciones</span>
                        <Link href="/dashboard/parts" className={getLinkClass('/dashboard/parts')} title="Repuestos">
                            <Package size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>Repuestos</span>
                        </Link>
                        <Link href="/dashboard/technicians/workload" className={getLinkClass('/dashboard/technicians/workload')} title="Carga de Trabajo">
                            <Activity size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>Carga de Trabajo</span>
                        </Link>
                        {userRole === 'ADMIN' && (
                            <Link href="/dashboard/settings/service-templates" className={getLinkClass('/dashboard/settings/service-templates')} title="Plantillas">
                                <FileCode size={18} className={styles['navIcon']} aria-hidden="true" />
                                <span className={styles['navLabel']}>Plantillas</span>
                            </Link>
                        )}
                        <Link href="/dashboard/customers" className={getLinkClass('/dashboard/customers')} title="Clientes">
                            <Users size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>Clientes</span>
                        </Link>
                    </div>

                    {/* Grupo 3: Ventas & Punto de Venta (5 ítems) */}
                    <div className={styles['navSection']}>
                        <span className={styles['navSectionTitle']}>Ventas & POS</span>
                        <Link href="/dashboard/pos" className={getLinkClass('/dashboard/pos')} title="Punto de Venta">
                            <ShoppingCart size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>Punto de Venta</span>
                        </Link>
                        <Link href="/dashboard/cash-register" className={getLinkClass('/dashboard/cash-register')} title="Caja">
                            <CircleDollarSign size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>Caja</span>
                        </Link>
                        <Link href="/dashboard/invoices" className={getLinkClass('/dashboard/invoices')} title="Facturación">
                            <Receipt size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>Facturación</span>
                        </Link>
                        <Link href="/dashboard/pos/quotations" className={getLinkClass('/dashboard/pos/quotations')} title="Cotizaciones">
                            <FileSpreadsheet size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>Cotizaciones</span>
                        </Link>
                        <Link href="/dashboard/pos/returns" className={getLinkClass('/dashboard/pos/returns')} title="Devoluciones">
                            <RotateCcw size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>Devoluciones</span>
                        </Link>
                    </div>

                    {/* Grupo 4: Administración (3 ítems) */}
                    <div className={styles['navSection']}>
                        <span className={styles['navSectionTitle']}>Administración</span>
                        <Link href="/dashboard/reports" className={getLinkClass('/dashboard/reports')} title="Reportes">
                            <BarChart3 size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>Reportes</span>
                        </Link>
                        <Link href="/dashboard/users" className={getLinkClass('/dashboard/users')} title="Usuarios">
                            <UserCog size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>Usuarios</span>
                        </Link>
                        <Link href="/dashboard/settings" className={getLinkClass('/dashboard/settings')} title="Configuración">
                            <Settings size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>Configuración</span>
                        </Link>
                    </div>
                </nav>
                <div className={styles['userProfile']}>
                    <div className={styles['themeSwitcherWrapper']} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <ThemeSwitcher />
                    </div>
                    {logoutButton}
                </div>
            </aside>
        </>
    );
}
