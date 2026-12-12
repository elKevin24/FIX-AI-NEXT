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
    Settings,
    Shield,
    PanelLeftClose,
    PanelLeftOpen
} from 'lucide-react';
import ThemeSwitcher from '@/components/ui/ThemeSwitcher';
import { useLocale } from '@/contexts/LocaleContext';
import { hasPermission, isAdmin, isManager } from '@/lib/auth-utils';
import styles from './Sidebar.module.css';

interface SidebarProps {
    logoutButton: React.ReactNode;
    userRole?: string;
}

const NAV_PATHS = [
    '/dashboard',
    '/dashboard/tickets',
    '/dashboard/tickets/pool',
    '/dashboard/parts',
    '/dashboard/technicians/workload',
    '/dashboard/settings/service-templates',
    '/dashboard/customers',
    '/dashboard/pos',
    '/dashboard/cash-register',
    '/dashboard/invoices',
    '/dashboard/pos/quotations',
    '/dashboard/pos/returns',
    '/dashboard/reports',
    '/dashboard/users',
    '/dashboard/admin/audit-logs',
    '/dashboard/settings',
];

export default function Sidebar({ logoutButton, userRole }: SidebarProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [isCollapsed, setIsCollapsed] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const pathname = usePathname();
    const toggleButtonRef = useRef<HTMLButtonElement>(null);
    const { t } = useLocale();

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

    const matchesNavPath = (path: string) => {
        if (!pathname) return false;
        // /dashboard solo debe activarse en la raíz, no en todas sus subrutas.
        if (path === '/dashboard') return pathname === '/dashboard';
        return pathname === path || pathname.startsWith(`${path}/`);
    };

    // El prefijo más específico gana: evita que /dashboard/pos y
    // /dashboard/pos/quotations se iluminen a la vez.
    const activeNavPath = NAV_PATHS.filter(matchesNavPath).sort((a, b) => b.length - a.length)[0];

    const isActive = (path: string) => activeNavPath === path;

    const getLinkClass = (path: string) => {
        return `${styles['navLink']} ${isActive(path) ? styles['active'] : ''}`;
    };

    const getAriaCurrent = (path: string) => (isActive(path) ? 'page' : undefined);

    const canManageTemplates = Boolean(userRole && hasPermission(userRole, 'canManageTemplates'));
    const canViewWorkload = !userRole || isAdmin(userRole);
    const canAccessPOS = !userRole || hasPermission(userRole, 'canCreatePOSSale');
    const canAccessCashRegister = !userRole || hasPermission(userRole, 'canManageCashRegister');
    const canAccessInvoices = !userRole || hasPermission(userRole, 'canGenerateInvoices') || hasPermission(userRole, 'canRegisterPayments');
    const canAccessQuotations = !userRole || hasPermission(userRole, 'canManageQuotations');
    const canAccessReturns = !userRole || hasPermission(userRole, 'canCreateCreditNotes') || hasPermission(userRole, 'canProcessRefunds');
    const showSalesSection = canAccessPOS || canAccessCashRegister || canAccessInvoices || canAccessQuotations || canAccessReturns;
    const canViewReports = !userRole || hasPermission(userRole, 'canViewReports');
    const canManageUsers = !userRole || hasPermission(userRole, 'canCreateUsers') || hasPermission(userRole, 'canEditUsers');
    const canViewAuditLogs = Boolean(userRole && (isAdmin(userRole) || isManager(userRole)));
    const isHiddenMobileDrawer = isMobile && !isOpen;

    return (
        <>
            {/* Mobile Toggle Button */}
            <button
                ref={toggleButtonRef}
                type="button"
                className={`${styles['mobileToggle']} ${isOpen ? styles['toggleOpen'] : ''}`}
                onClick={() => setIsOpen(!isOpen)}
                aria-label={isOpen ? t('nav.closeMenu') : t('nav.openMenu')}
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
                className={`${styles['sidebar']} ${isOpen ? styles['open'] : ''} ${isCollapsed ? styles['collapsed'] : ''}`}
                aria-label={t('nav.navigationMenu')}
                aria-hidden={isHiddenMobileDrawer || undefined}
                inert={isHiddenMobileDrawer || undefined}
            >
                <div className={styles['logo']}>
                    <div className={styles['logoBrand']}>
                        <div className={styles['logoIcon']} aria-hidden="true" />
                        <h2 className={styles['logoText']}>FIX Workshop</h2>
                    </div>
                    <button
                        type="button"
                        onClick={toggleCollapse}
                        className={styles['desktopToggle']}
                        aria-label={isCollapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')}
                        title={isCollapsed ? t('nav.expandMenu') : t('nav.collapseMenu')}
                    >
                        {isCollapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
                    </button>
                </div>
                <nav className={styles['nav']} aria-label={t('nav.dashboardSections')}>
                    {/* Grupo 1: General (3 ítems) */}
                    <div className={styles['navSection']}>
                        <span className={styles['navSectionTitle']}>{t('nav.section.general')}</span>
                        <Link href="/dashboard" className={getLinkClass('/dashboard')} title={t('nav.home')} aria-current={getAriaCurrent('/dashboard')}>
                            <Home size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>{t('nav.home')}</span>
                        </Link>
                        <Link href="/dashboard/tickets" className={getLinkClass('/dashboard/tickets')} title={t('nav.tickets')} aria-current={getAriaCurrent('/dashboard/tickets')}>
                            <Ticket size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>{t('nav.tickets')}</span>
                        </Link>
                        <Link href="/dashboard/tickets/pool" className={getLinkClass('/dashboard/tickets/pool')} title={t('nav.ticketPool')} aria-current={getAriaCurrent('/dashboard/tickets/pool')}>
                            <Layers size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>{t('nav.ticketPool')}</span>
                        </Link>
                    </div>

                    {/* Grupo 2: Taller & Operaciones */}
                    <div className={styles['navSection']}>
                        <span className={styles['navSectionTitle']}>{t('nav.section.operations')}</span>
                        <Link href="/dashboard/parts" className={getLinkClass('/dashboard/parts')} title={t('nav.parts')} aria-current={getAriaCurrent('/dashboard/parts')}>
                            <Package size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>{t('nav.parts')}</span>
                        </Link>
                        {canViewWorkload && (
                            <Link href="/dashboard/technicians/workload" className={getLinkClass('/dashboard/technicians/workload')} title={t('nav.workload')} aria-current={getAriaCurrent('/dashboard/technicians/workload')}>
                                <Activity size={18} className={styles['navIcon']} aria-hidden="true" />
                                <span className={styles['navLabel']}>{t('nav.workload')}</span>
                            </Link>
                        )}
                        {canManageTemplates && (
                            <Link href="/dashboard/settings/service-templates" className={getLinkClass('/dashboard/settings/service-templates')} title={t('nav.templates')} aria-current={getAriaCurrent('/dashboard/settings/service-templates')}>
                                <FileCode size={18} className={styles['navIcon']} aria-hidden="true" />
                                <span className={styles['navLabel']}>{t('nav.templates')}</span>
                            </Link>
                        )}
                        <Link href="/dashboard/customers" className={getLinkClass('/dashboard/customers')} title={t('nav.customers')} aria-current={getAriaCurrent('/dashboard/customers')}>
                            <Users size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>{t('nav.customers')}</span>
                        </Link>
                    </div>

                    {/* Grupo 3: Ventas & Punto de Venta (filtrado por RBAC) */}
                    {showSalesSection && (
                        <div className={styles['navSection']}>
                            <span className={styles['navSectionTitle']}>{t('nav.section.sales')}</span>
                            {canAccessPOS && (
                                <Link href="/dashboard/pos" className={getLinkClass('/dashboard/pos')} title={t('nav.pos')} aria-current={getAriaCurrent('/dashboard/pos')}>
                                    <ShoppingCart size={18} className={styles['navIcon']} aria-hidden="true" />
                                    <span className={styles['navLabel']}>{t('nav.pos')}</span>
                                </Link>
                            )}
                            {canAccessCashRegister && (
                                <Link href="/dashboard/cash-register" className={getLinkClass('/dashboard/cash-register')} title={t('nav.cashRegister')} aria-current={getAriaCurrent('/dashboard/cash-register')}>
                                    <CircleDollarSign size={18} className={styles['navIcon']} aria-hidden="true" />
                                    <span className={styles['navLabel']}>{t('nav.cashRegister')}</span>
                                </Link>
                            )}
                            {canAccessInvoices && (
                                <Link href="/dashboard/invoices" className={getLinkClass('/dashboard/invoices')} title={t('nav.invoices')} aria-current={getAriaCurrent('/dashboard/invoices')}>
                                    <Receipt size={18} className={styles['navIcon']} aria-hidden="true" />
                                    <span className={styles['navLabel']}>{t('nav.invoices')}</span>
                                </Link>
                            )}
                            {canAccessQuotations && (
                                <Link href="/dashboard/pos/quotations" className={getLinkClass('/dashboard/pos/quotations')} title={t('nav.quotations')} aria-current={getAriaCurrent('/dashboard/pos/quotations')}>
                                    <FileSpreadsheet size={18} className={styles['navIcon']} aria-hidden="true" />
                                    <span className={styles['navLabel']}>{t('nav.quotations')}</span>
                                </Link>
                            )}
                            {canAccessReturns && (
                                <Link href="/dashboard/pos/returns" className={getLinkClass('/dashboard/pos/returns')} title={t('nav.returns')} aria-current={getAriaCurrent('/dashboard/pos/returns')}>
                                    <RotateCcw size={18} className={styles['navIcon']} aria-hidden="true" />
                                    <span className={styles['navLabel']}>{t('nav.returns')}</span>
                                </Link>
                            )}
                        </div>
                    )}

                    {/* Grupo 4: Administración */}
                    <div className={styles['navSection']}>
                        <span className={styles['navSectionTitle']}>{t('nav.section.admin')}</span>
                        {canViewReports && (
                            <Link href="/dashboard/reports" className={getLinkClass('/dashboard/reports')} title={t('nav.reports')} aria-current={getAriaCurrent('/dashboard/reports')}>
                                <BarChart3 size={18} className={styles['navIcon']} aria-hidden="true" />
                                <span className={styles['navLabel']}>{t('nav.reports')}</span>
                            </Link>
                        )}
                        {canManageUsers && (
                            <Link href="/dashboard/users" className={getLinkClass('/dashboard/users')} title={t('nav.users')} aria-current={getAriaCurrent('/dashboard/users')}>
                                <UserCog size={18} className={styles['navIcon']} aria-hidden="true" />
                                <span className={styles['navLabel']}>{t('nav.users')}</span>
                            </Link>
                        )}
                        {canViewAuditLogs && (
                            <Link href="/dashboard/admin/audit-logs" className={getLinkClass('/dashboard/admin/audit-logs')} title={t('nav.audit')} aria-current={getAriaCurrent('/dashboard/admin/audit-logs')}>
                                <Shield size={18} className={styles['navIcon']} aria-hidden="true" />
                                <span className={styles['navLabel']}>{t('nav.audit')}</span>
                            </Link>
                        )}
                        <Link href="/dashboard/settings" className={getLinkClass('/dashboard/settings')} title={t('nav.settings')} aria-current={getAriaCurrent('/dashboard/settings')}>
                            <Settings size={18} className={styles['navIcon']} aria-hidden="true" />
                            <span className={styles['navLabel']}>{t('nav.settings')}</span>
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
