import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import type { UserRole } from '@prisma/client';
import UsersClient from './UsersClient';

vi.mock('next/link', () => ({
  default: ({ children, href, className }: { children: React.ReactNode; href: string; className?: string }) => (
    <a href={href} className={className}>{children}</a>
  ),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/dashboard/users',
}));

vi.mock('@/lib/auth-utils', () => ({
  ROLE_LABELS: { ADMIN: 'Administrador', VIEWER: 'Lectura' },
  ROLE_COLORS: {
    ADMIN: { bg: 'bg-admin', text: 'text-admin' },
    VIEWER: { bg: 'bg-viewer', text: 'text-viewer' },
  },
  hasPermission: () => true,
  canModifyUser: () => true,
}));

vi.mock('./DeleteUserButton', () => ({
  default: () => null,
}));

describe('UsersClient', () => {
  it('renders Edit as a link to the user edit route without a nested button', () => {
    const adminRole = 'ADMIN' as UserRole;

    render(
      <UsersClient
        data={[{
          id: 'user-1',
          email: 'admin@example.com',
          firstName: 'Admin',
          lastName: 'Principal',
          name: null,
          role: adminRole,
          isActive: true,
          lastLoginAt: null,
          passwordMustChange: false,
          createdAt: new Date('2026-01-01'),
        }]}
        currentUserId="user-1"
        currentUserRole={adminRole}
      />
    );

    const editLink = screen.getByRole('link', { name: 'Editar' });

    expect(editLink.getAttribute('href')).toBe('/dashboard/users/user-1/edit');
    expect(editLink.querySelector('button')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull();

    // La gestión de disponibilidad vive ahora en /dashboard/technicians (#109):
    // la tabla de usuarios ya no enlaza a ella.
    expect(screen.queryByRole('link', { name: 'Disponibilidad' })).toBeNull();
  });

  it('hides Availability link for VIEWER and inactive users', () => {
    const adminRole = 'ADMIN' as UserRole;
    const viewerRole = 'VIEWER' as UserRole;

    render(
      <UsersClient
        data={[{
          id: 'user-2',
          email: 'viewer@example.com',
          firstName: 'Solo',
          lastName: 'Lectura',
          name: 'Solo Lectura',
          role: viewerRole,
          isActive: true,
          lastLoginAt: null,
          passwordMustChange: false,
          createdAt: new Date('2026-01-01'),
        }]}
        currentUserId="admin-1"
        currentUserRole={adminRole}
      />
    );

    expect(screen.queryByRole('link', { name: 'Disponibilidad' })).toBeNull();
  });
});
