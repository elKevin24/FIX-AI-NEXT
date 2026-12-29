'use client';

import { useRef } from 'react';
import { useServerInsertedHTML } from 'next/navigation';

export const THEME_SCRIPT = `
(function() {
  try {
    var match = document.cookie.match(/(?:^|;\\s*)theme=([^;]+)/);
    var cookieTheme = match ? decodeURIComponent(match[1]) : null;
    var savedTheme = cookieTheme || localStorage.getItem('theme') || 'auto';
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var resolved = savedTheme === 'auto'
      ? (prefersDark ? 'dark' : 'light')
      : (['light', 'light-colorblind', 'dark', 'dark-colorblind'].indexOf(savedTheme) !== -1
          ? savedTheme
          : (prefersDark ? 'dark' : 'light'));
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.style.colorScheme = (resolved === 'light' || resolved === 'light-colorblind') ? 'light' : 'dark';
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'light');
    document.documentElement.style.colorScheme = 'light';
  }
})();
`;

export default function ThemeInit({ nonce }: { nonce?: string }) {
  const insertedRef = useRef(false);

  useServerInsertedHTML(() => {
    if (insertedRef.current) return null;
    insertedRef.current = true;
    return (
      <script
        nonce={nonce}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}
      />
    );
  });

  return null;
}
