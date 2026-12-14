const dsn = process.env['NEXT_PUBLIC_SENTRY_DSN'];

// Sentry se carga de forma diferida (#performance): el SDK es el chunk más
// grande del cliente y no hace falta en el critical path. Se inicializa en
// idle (o tras el load) y los errores tempranos no se capturan, trade-off
// aceptado a cambio de mejorar LCP/TBT de la primera pintura.
function initSentry() {
  void import('@sentry/nextjs')
    .then((Sentry) => {
      Sentry.init({
        dsn,
        environment: process.env['NEXT_PUBLIC_VERCEL_ENV'] || process.env.NODE_ENV,
        tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
      });
    })
    .catch(() => {
      // Sin Sentry si el chunk falla; nunca romper la app por telemetría.
    });
}

if (dsn && typeof window !== 'undefined') {
  const schedule = () => {
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(initSentry, { timeout: 3000 });
    } else {
      setTimeout(initSentry, 1);
    }
  };
  if (document.readyState === 'complete') {
    schedule();
  } else {
    window.addEventListener('load', schedule, { once: true });
  }
}

export function onRouterTransitionStart(href: string, navigationType: 'push' | 'replace' | 'traverse') {
  void import('@sentry/nextjs')
    .then((Sentry) => Sentry.captureRouterTransitionStart?.(href, navigationType))
    .catch(() => {});
}
