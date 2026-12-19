import { signOut, auth } from '@/auth';
import { redirect } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { SubmitButton } from '@/components/ui/SubmitButton';
import styles from './dashboard.module.css';
import Sidebar from '@/components/dashboard/Sidebar';
import TopNav from '@/components/dashboard/TopNav';
import { ToastProvider } from '@/contexts/ToastContext';
import ToastContainer from '@/components/ui/ToastContainer';
import PresenceTracker from '@/components/dashboard/PresenceTracker';
import DeferredAnalyticsEvent from '@/components/analytics/DeferredAnalyticsEvent';
// We don't import Sidebar.module.css here, the component handles it.

export default async function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const session = await auth();
    if (!session?.user?.tenantId) {
        redirect('/login');
    }
    // Logout button passed as a server component/slot to client component
    const logoutButton = (
        <form
            action={async () => {
                'use server';
                await signOut({ redirectTo: '/login' });
            }}
            style={{ width: '100%' }}
        >
            <SubmitButton
                variant="secondary"
                fullWidth
                pendingText="Cerrando..."
                leftIcon={<LogOut size={18} aria-hidden="true" />}
                style={{
                    minHeight: '2.75rem',
                    borderColor: 'var(--color-error-300)',
                    color: 'var(--color-error-700)',
                }}
            >
                <span className="sidebar-logout-label">Cerrar Sesión</span>
            </SubmitButton>
        </form>
    );

    return (
        <ToastProvider>
            <PresenceTracker />
            <DeferredAnalyticsEvent event="login_success" />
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