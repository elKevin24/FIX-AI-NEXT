import { signOut, auth } from '@/auth';
import { LogOut } from 'lucide-react';
import styles from './dashboard.module.css';
import Sidebar from '@/components/dashboard/Sidebar';
import TopNav from '@/components/dashboard/TopNav';
import { ToastProvider } from '@/context/ToastContext';
import ToastContainer from '@/components/ui/ToastContainer';
// We don't import Sidebar.module.css here, the component handles it.

export default async function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const session = await auth();
    // Logout button passed as a server component/slot to client component
    const logoutButton = (
        <form
            action={async () => {
                'use server';
                await signOut();
            }}
            style={{ width: '100%' }}
        >
            <button
                type="submit"
                style={{
                    width: '100%',
                    minHeight: '2.75rem',
                    padding: '0.75rem 1rem',
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-error-300)',
                    borderRadius: '0.75rem',
                    cursor: 'pointer',
                    color: 'var(--color-error-700)',
                    fontSize: '0.9rem',
                    fontWeight: 600,
                    transition: 'all 0.2s ease',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    boxSizing: 'border-box'
                }}
            >
                <LogOut size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
                <span className="sidebar-logout-label">Cerrar Sesión</span>
            </button>
        </form>
    );

    return (
        <ToastProvider>
            <div className={styles['container']}>
                <Sidebar logoutButton={logoutButton} userRole={session?.user?.role} />
                <main id="main-content" tabIndex={-1} className={styles['mainContent']}>
                    <TopNav />
                    {children}
                </main>
                <ToastContainer />
            </div>
        </ToastProvider>
    );
}