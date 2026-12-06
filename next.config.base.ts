import type { NextConfig } from "next";
import { withSerwist } from "@serwist/turbopack";

const isProduction = process.env.NODE_ENV === 'production';

const HOSTNAME_CHARS_PATTERN = /^[a-zA-Z0-9.-]+$/;

function isValidEmbedOrigin(entry: string): boolean {
  if (entry === "'self'") return true;

  const lower = entry.toLowerCase();
  const scheme = lower.startsWith('https://')
    ? 'https://'
    : lower.startsWith('http://')
      ? 'http://'
      : null;
  if (!scheme) return false;

  const authority = lower.slice(scheme.length);
  if (
    !authority ||
    authority.includes('/') ||
    authority.includes('?') ||
    authority.includes('#') ||
    authority.includes('@')
  ) {
    return false;
  }

  const normalizedForUrl = authority.startsWith('*.')
    ? `${scheme}wildcard.${authority.slice(2)}`
    : lower;

  try {
    const parsed = new URL(normalizedForUrl);
    if (parsed.origin !== normalizedForUrl) return false;
    return (
      HOSTNAME_CHARS_PATTERN.test(parsed.hostname) &&
      !parsed.hostname.startsWith('.') &&
      !parsed.hostname.endsWith('.') &&
      !parsed.hostname.includes('..')
    );
  } catch {
    return false;
  }
}

function parseAllowedEmbedOrigins(rawOrigins: string | undefined): string[] {
  if (!rawOrigins) return [];

  const entries = rawOrigins
    .split(/[\s,]+/)
    .map((entry) => entry.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return Array.from(new Set(entries.filter(isValidEmbedOrigin)));
}

function buildSecurityHeaders() {
  const allowedEmbedOrigins = parseAllowedEmbedOrigins(process.env['ALLOW_EMBED_ORIGINS']);
  const externalEmbedOrigins = allowedEmbedOrigins.filter((origin) => origin !== "'self'");
  const hasEmbedOrigins = allowedEmbedOrigins.length > 0;

  const frameAncestorsDirective = hasEmbedOrigins
    ? ["frame-ancestors", "'self'", ...externalEmbedOrigins].join(' ')
    : "frame-ancestors 'none'";

  // Pragmatic CSP (per Next.js docs "Without Nonces"):
  // allows the inline scripts/styles Next.js emits while blocking objects,
  // base-uri redirection, clickjacking and mixed content in production.
  const cspHeader = [
    "default-src 'self'",
    isProduction
      ? "script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://va.vercel-scripts.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.public.blob.vercel-storage.com",
    "font-src 'self' data:",
    isProduction
      ? "connect-src 'self' https:"
      : "connect-src 'self' https: wss: ws:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    frameAncestorsDirective,
    ...(isProduction ? ["upgrade-insecure-requests"] : []),
  ].join('; ');

  const xFrameOptionsHeader = !hasEmbedOrigins
    ? [{ key: 'X-Frame-Options', value: 'DENY' }]
    : externalEmbedOrigins.length === 0
      ? [{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }]
      : [];

  return { cspHeader, xFrameOptionsHeader };
}

const nextConfig: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  compress: true,
  allowedDevOrigins: ['localhost', '127.0.0.1', '*.run.app'],
  deploymentId: process.env['NEXT_DEPLOYMENT_ID'] || process.env['VERCEL_DEPLOYMENT_ID'] || undefined,

  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 31536000,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'fix-ai-next.vercel.app',
      },
      {
        protocol: 'https',
        hostname: '*.public.blob.vercel-storage.com',
      },
    ],
  },

  experimental: {
    optimizePackageImports: [
      '@tanstack/react-table',
      'recharts',
      'lucide-react',
      'date-fns',
      'zod',
      '@react-email/components',
    ],
    serverActions: {
      bodySizeLimit: '2mb',
    },
  },

  async headers() {
    const { cspHeader, xFrameOptionsHeader } = buildSecurityHeaders();

    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on',
          },
          ...xFrameOptionsHeader,
          ...(isProduction
            ? [
                {
                  key: 'Strict-Transport-Security',
                  value: 'max-age=63072000; includeSubDomains; preload',
                },
              ]
            : []),
          {
            key: 'Content-Security-Policy',
            value: cspHeader,
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
        ],
      },
      {
        source: '/:all*(svg|jpg|jpeg|png|webp|avif|ico|woff|woff2)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/manifest.json',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400',
          },
        ],
      },
      {
        source: '/sitemap.xml',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=3600',
          },
        ],
      },
      {
        source: '/robots.txt',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=3600',
          },
        ],
      },
      {
        source: '/llm.txt',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=3600',
          },
        ],
      },
    ];
  },
};

export const serwistNextConfig = withSerwist(nextConfig);
export default serwistNextConfig;
