'use client';

import React from 'react';
import { useLocale } from '@/contexts/LocaleContext';
import styles from './LocaleSwitcher.module.css';

export default function LocaleSwitcher() {
  const { locale, setLocale, t } = useLocale();
  const nextLocale = locale === 'es' ? 'en' : 'es';

  return (
    <button
      type="button"
      onClick={() => setLocale(nextLocale)}
      aria-label={`${t('nav.language')}: ${locale.toUpperCase()}`}
      title={`${t('nav.language')}: ${locale === 'es' ? 'Español' : 'English'}`}
      className={styles['switcherBtn']}
    >
      {locale.toUpperCase()}
    </button>
  );
}
