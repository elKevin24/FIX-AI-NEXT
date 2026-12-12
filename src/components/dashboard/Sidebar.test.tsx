import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import Sidebar from './Sidebar';

// Mock usePathname con ruta mutable por test
const mockPathname = vi.hoisted(() => ({ current: '/dashboard' }));
vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname.current,
}));

// Mock Link to avoid Next.js routing issues in test
vi.mock('next/link', () => {
  return {
    default: ({ children, href, className, ...rest }: {
      children: ReactNode;
      href: string;
      className?: string;
    } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
      <a href={href} className={className} {...rest}>{children}</a>
    ),
  };
});

// Mock ThemeContext
vi.mock('@/contexts/ThemeContext', () => ({
  useTheme: () => ({
    theme: 'light',
    setTheme: vi.fn(),
    resolvedTheme: 'light',
  }),
}));

// Mock NotificationBell
vi.mock('./NotificationBell', () => ({
  default: () => <div data-testid="notification-bell">🔔</div>,
}));

// Mock ThemeSwitcher (to avoid its own internal complexity in this test)
vi.mock('@/components/ui/ThemeSwitcher', () => ({
  default: () => <div data-testid="theme-switcher">🎨</div>,
}));

describe('Sidebar Component', () => {
  const logoutButton = <button>Cerrar Sesión</button>;

  it('renders navigation links correctly', () => {
    render(<Sidebar logoutButton={logoutButton} />);
    
    expect(screen.getByText('Inicio')).toBeDefined();
    expect(screen.getByText('Tickets')).toBeDefined();
    expect(screen.getByText('Clientes')).toBeDefined();
    expect(screen.getByText('Usuarios')).toBeDefined();
    expect(screen.getByText('Configuración')).toBeDefined();
  });

  it('renders the logout button', () => {
    render(<Sidebar logoutButton={logoutButton} />);
    expect(screen.getByText('Cerrar Sesión')).toBeDefined();
  });

  it('toggles sidebar on mobile button click', () => {
    render(<Sidebar logoutButton={logoutButton} />);

    // Find the toggle button (it has aria-label="Abrir menú" or "Toggle Menu")
    const toggleBtn = screen.getByLabelText(/abrir menú|toggle menu/i);
    
    // Initially, class 'open' should NOT be present (assuming default state is closed)
    // Note: We check classList because CSS modules might hash names, but we used global 'open' in CSS module composition?
    // Wait, in Sidebar.tsx: className={`${styles['sidebar']} ${isOpen ? styles['open'] : ''}`}
    // We need to know what `styles['open']` resolves to.
    // In test environment with CSS modules, standard setup usually returns the key name or an object.
    // Vitest + standard vite-plugin-react usually handles CSS modules by returning unique strings.
    
    // Let's rely on the fact that we can check if the button click changes something.
    // Or better, checking if the state update triggers re-render with different class.
    
    fireEvent.click(toggleBtn);
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
  });

  it('marks only the most specific nav item as active', () => {
    mockPathname.current = '/dashboard/pos/quotations';
    const { rerender } = render(<Sidebar logoutButton={logoutButton} userRole="ADMIN" />);

    expect(screen.getByRole('link', { name: 'Cotizaciones' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Punto de Venta' }).getAttribute('aria-current')).toBeNull();

    mockPathname.current = '/dashboard/settings/service-templates';
    rerender(<Sidebar logoutButton={logoutButton} userRole="ADMIN" />);

    expect(screen.getByRole('link', { name: 'Plantillas' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Configuración' }).getAttribute('aria-current')).toBeNull();

    mockPathname.current = '/dashboard';
  });

  it('shows the templates link to SUPER_ADMIN', () => {
    render(<Sidebar logoutButton={logoutButton} userRole="SUPER_ADMIN" />);
    expect(screen.getByText('Plantillas')).toBeDefined();
  });

  it('hides restricted links for TECHNICIAN and shows authorized links for MANAGER/ADMIN', () => {
    const { rerender } = render(<Sidebar logoutButton={logoutButton} userRole="TECHNICIAN" />);
    expect(screen.queryByText('Reportes')).toBeNull();
    expect(screen.queryByText('Plantillas')).toBeNull();
    expect(screen.queryByText('Usuarios')).toBeNull();
    expect(screen.queryByText('Auditoría')).toBeNull();
    expect(screen.queryByText('Punto de Venta')).toBeNull();

    rerender(<Sidebar logoutButton={logoutButton} userRole="MANAGER" />);
    expect(screen.getByText('Reportes')).toBeDefined();
    expect(screen.getByText('Plantillas')).toBeDefined();
    expect(screen.getByText('Auditoría')).toBeDefined();
    expect(screen.queryByText('Carga de Trabajo')).toBeNull();
    expect(screen.getByText('Punto de Venta')).toBeDefined();

    rerender(<Sidebar logoutButton={logoutButton} userRole="ADMIN" />);
    expect(screen.getByText('Carga de Trabajo')).toBeDefined();
    expect(screen.getByText('Usuarios')).toBeDefined();

    rerender(<Sidebar logoutButton={logoutButton} userRole="VIEWER" />);
    expect(screen.getByText('Reportes')).toBeDefined();
    expect(screen.queryByText('Punto de Venta')).toBeNull();
    expect(screen.queryByText('Auditoría')).toBeNull();
  });

  it('translates sidebar navigation labels when locale is set to English', async () => {
    const { LocaleProvider } = await import('@/contexts/LocaleContext');
    window.localStorage.setItem('NEXT_LOCALE', 'en');
    render(
      <LocaleProvider>
        <Sidebar logoutButton={logoutButton} userRole="ADMIN" />
      </LocaleProvider>
    );
    expect(screen.getByText('Home')).toBeDefined();
    expect(screen.getByText('Parts')).toBeDefined();
    expect(screen.getByText('Point of Sale')).toBeDefined();
    expect(screen.getByText('Settings')).toBeDefined();
    window.localStorage.removeItem('NEXT_LOCALE');
  });
});
