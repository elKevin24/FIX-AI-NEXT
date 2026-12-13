'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import { Search } from 'lucide-react';
import styles from './customers.module.css';

export default function CustomerSearchFilters() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const { replace } = useRouter();
  const inputId = useId();
  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      const params = new URLSearchParams(searchParams);
      if (searchTerm) {
        params.set('search', searchTerm);
      } else {
        params.delete('search');
      }
      replace(`${pathname}?${params.toString()}`);
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [searchTerm, pathname, replace, searchParams]);

  return (
    <div className={styles['filtersContainer']} style={{ marginBottom: '1.5rem' }}>
      <div className={styles['searchBox']} style={{ position: 'relative', maxWidth: '400px' }}>
        <label htmlFor={inputId} className="sr-only">
          Buscar clientes por nombre, correo, teléfono o NIT
        </label>
        <input
          id={inputId}
          type="text"
          placeholder="Buscar por nombre, email, teléfono o NIT..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{
            width: '100%',
            minHeight: '44px',
            padding: '0.75rem 1rem 0.75rem 2.5rem',
            borderRadius: '0.75rem',
            border: '1px solid var(--color-border-medium)',
            background: 'var(--color-surface)',
            color: 'var(--color-text-primary)',
            fontSize: '0.875rem',
          }}
        />
        <Search
          size={18}
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: '0.75rem',
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--color-text-tertiary)',
            pointerEvents: 'none',
          }}
        />
      </div>
    </div>
  );
}
