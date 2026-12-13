'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { WrenchIcon, SearchIcon, LogInIcon } from '@/components/home/Icons';
import styles from '@/app/(marketing)/page.module.css';

const NAV_LINKS = [
  { href: '#servicios', label: 'Servicios' },
  { href: '#caracteristicas', label: 'Funciones' },
  { href: '#flujo', label: 'Flujo Operativo' },
  { href: '#roles', label: 'Equipo' },
];

export default function LandingHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        toggleBtnRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen]);

  return (
    <header className={styles['header']}>
      <div className={styles['navContainer']}>
        <Link href="/" className={styles['logoArea']}>
          <div className={styles['logoIcon']} aria-hidden="true">
            <WrenchIcon size={22} />
          </div>
          <span className={styles['logoTitle']}>FIX Workshop</span>
        </Link>

        <nav className={styles['navMenu']} aria-label="Navegación principal">
          {NAV_LINKS.map((item) => (
            <Link key={item.href} href={item.href} className={styles['navMenuLink']}>
              {item.label}
            </Link>
          ))}
        </nav>

        <div className={styles['navLinks']}>
          <Link href="/tickets/status" className={styles['navBtnSecondary']}>
            <SearchIcon size={16} aria-hidden="true" />
            <span>Consultar Ticket</span>
          </Link>
          <Link href="/login" className={styles['navBtnPrimary']}>
            <LogInIcon size={16} aria-hidden="true" />
            <span>Acceso al Taller</span>
          </Link>
          <button
            ref={toggleBtnRef}
            type="button"
            className={styles['mobileMenuBtn']}
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="landing-mobile-menu"
            aria-label={menuOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
          >
            {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          id="landing-mobile-menu"
          className={styles['mobileDrawer']}
          aria-label="Navegación móvil"
        >
          <div className={styles['mobileDrawerLinks']}>
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={styles['mobileDrawerLink']}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </Link>
            ))}
          </div>
          <div className={styles['mobileDrawerActions']}>
            <Link
              href="/tickets/status"
              className={styles['mobileDrawerSecondaryBtn']}
              onClick={() => setMenuOpen(false)}
            >
              <SearchIcon size={16} aria-hidden="true" />
              <span>Consultar Ticket</span>
            </Link>
            <Link
              href="/login"
              className={styles['mobileDrawerPrimaryBtn']}
              onClick={() => setMenuOpen(false)}
            >
              <LogInIcon size={16} aria-hidden="true" />
              <span>Acceso al Taller</span>
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
