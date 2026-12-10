'use client';

import React, { useEffect, useState } from 'react';
import { SerwistProvider } from '@serwist/turbopack/react';
import styles from './PWAProvider.module.css';

export function PWAProvider({ children }: { children: React.ReactNode }) {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    // En desarrollo desregistrar service workers para no servir chunks obsoletos
    if (process.env.NODE_ENV === 'development' && 'serviceWorker' in navigator) {
      if (typeof navigator.serviceWorker.getRegistrations === 'function') {
        navigator.serviceWorker.getRegistrations().then((registrations) => {
          for (const registration of registrations) {
            registration.unregister();
          }
        }).catch(() => undefined);
      }
      if ('caches' in window && typeof caches.keys === 'function') {
        caches.keys().then((keys) => {
          for (const key of keys) {
            caches.delete(key);
          }
        }).catch(() => undefined);
      }
      return;
    }

    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    let isCancelled = false;
    let refreshing = false;
    let hadController = Boolean(navigator.serviceWorker.controller);
    let cleanups: Array<() => void> = [];

    const handleControllerChange = () => {
      if (!hadController) {
        hadController = true;
        return;
      }
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    navigator.serviceWorker.getRegistration().then((registration) => {
      if (isCancelled || !registration) return;

      if (registration.waiting) {
        setWaitingWorker(registration.waiting);
      }

      const handleUpdateFound = () => {
        const installing = registration.installing;
        if (!installing) return;

        const handleStateChange = () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            setWaitingWorker(installing);
            setDismissed(false);
          }
        };

        installing.addEventListener('statechange', handleStateChange);
        cleanups.push(() => installing.removeEventListener('statechange', handleStateChange));
      };

      registration.addEventListener('updatefound', handleUpdateFound);
      cleanups.push(() => registration.removeEventListener('updatefound', handleUpdateFound));
    }).catch(() => undefined);

    return () => {
      isCancelled = true;
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      for (const cleanup of cleanups) cleanup();
      cleanups = [];
    };
  }, []);

  const handleApplyUpdate = () => {
    if (!waitingWorker) return;
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  };

  const updateBanner = waitingWorker && !dismissed ? (
    <div
      role="status"
      aria-live="polite"
      className={styles['updateBanner']}
    >
      <p className={styles['updateText']}>
        Hay una nueva versión disponible.
      </p>
      <div className={styles['updateActions']}>
        <button
          type="button"
          className={styles['dismissButton']}
          onClick={() => setDismissed(true)}
        >
          Más tarde
        </button>
        <button
          type="button"
          className={styles['updateButton']}
          onClick={handleApplyUpdate}
        >
          Actualizar ahora
        </button>
      </div>
    </div>
  ) : null;

  if (process.env.NODE_ENV === 'development') {
    return (
      <>
        {children}
        {updateBanner}
      </>
    );
  }

  return (
    <SerwistProvider swUrl="/serwist/sw.js">
      {children}
      {updateBanner}
    </SerwistProvider>
  );
}
