'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { logPageAccess } from '@/lib/actions/audit-actions';

/**
 * Best-effort presence/page tracking (#108): notifies the server on each
 * dashboard route change so UserPresence and the MODULE_ACCESSED audit trail
 * stay up to date. Failures never affect navigation.
 */
export default function PresenceTracker() {
  const pathname = usePathname();
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || pathname === lastPath.current) return;
    lastPath.current = pathname;
    logPageAccess(pathname).catch(() => {
      // Presence tracking is best-effort
    });
  }, [pathname]);

  return null;
}
