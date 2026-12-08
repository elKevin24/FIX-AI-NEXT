/// <reference lib="esnext" />
/// <reference lib="webworker" />
import { defaultCache } from "@serwist/turbopack/worker";
import type { PrecacheEntry, RuntimeCaching, SerwistGlobalConfig } from "serwist";
import { NetworkOnly, Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const OFFLINE_FALLBACK_URL = "/~offline";
const OFFLINE_CACHE_NAME = "offline-fallback-v1";

function isPrivateOrSensitivePath(pathname: string): boolean {
  return (
    pathname.startsWith("/api/") ||
    pathname === "/api" ||
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/tickets/status/") ||
    pathname === "/login"
  );
}

// Reglas de privacidad ANTES de defaultCache: nunca guardar datos privados ni HTML autenticado en Cache Storage
const runtimeCaching: RuntimeCaching[] = [
  {
    matcher: ({ sameOrigin, url: { pathname } }) =>
      sameOrigin && isPrivateOrSensitivePath(pathname),
    handler: new NetworkOnly(),
  },
  ...defaultCache,
];

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: false,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching,
  fallbacks: {
    entries: [
      {
        url: OFFLINE_FALLBACK_URL,
        matcher({ request }) {
          return request.destination === "document";
        },
      },
    ],
  },
});

// Garantizar copia offline de /~offline incluso cuando el layout raíz es dinámico
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE_NAME)
      .then((cache) => cache.add(new Request(OFFLINE_FALLBACK_URL, { cache: "reload" })))
      .catch(() => undefined)
  );
});

serwist.setCatchHandler(async ({ request }) => {
  if (request.destination === "document") {
    const cached = await caches.match(OFFLINE_FALLBACK_URL);
    if (cached) return cached;
  }
  return Response.error();
});

// Permitir activación controlada cuando el usuario pulsa "Actualizar" en PWAProvider
self.addEventListener("message", (event) => {
  if (event.origin !== self.location.origin) {
    return;
  }
  if (event.data && event.data.type === "SKIP_WAITING") {
    void self.skipWaiting();
  }
});

serwist.addEventListeners();
