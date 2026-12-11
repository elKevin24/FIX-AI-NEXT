import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: [],
    exclude: ['tests/e2e/**', 'node_modules/**'],
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      'server-only': path.resolve(import.meta.dirname, 'src/test-utils/server-only-stub.ts'),
      'client-only': path.resolve(import.meta.dirname, 'src/test-utils/server-only-stub.ts'),
      '@prisma/client/runtime/library': path.resolve(import.meta.dirname, 'node_modules/@prisma/client/runtime/client'),
    },
    server: {
      deps: {
        inline: ['next-auth'],
      },
    },
    env: {
      DATABASE_URL:
        process.env['RUN_DB_INTEGRATION_TESTS'] === 'true' && process.env['DATABASE_URL']
          ? process.env['DATABASE_URL']
          : 'postgresql://dummy:dummy@localhost:5432/dummy',
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      all: true,
      exclude: [
        '**/*.test.*',
        '**/*.spec.*',
        '**/node_modules/**',
        'vitest.config.ts',
        'src/**/*.d.ts',
      ],
      // Issue #129: medido 2026-12-11 lines 70.73, statements 69.49,
      // functions 68.14, branches 59.71. Margen bajo lo medido para
      // bloquear regresiones. Rampa: +5 pts/release en críticos hasta
      // >=60% lines; nunca bajar para pasar. src/app/api/cron/** está
      // en 0% (issue #117): sin suelo positivo hasta tener tests.
      thresholds: {
        statements: 60,
        branches: 50,
        functions: 60,
        lines: 60,
        'src/lib/actions/**': { statements: 50, branches: 40, functions: 60, lines: 50 },
        'src/use-cases/pos/**': { statements: 70, branches: 60, functions: 75, lines: 70 },
        'src/use-cases/invoices/**': { statements: 52, branches: 40, functions: 38, lines: 54 },
        'src/use-cases/quotations/**': { statements: 85, branches: 70, functions: 90, lines: 85 },
        'src/use-cases/credit-notes/**': { statements: 80, branches: 70, functions: 85, lines: 80 },
        'src/use-cases/tickets/**': { statements: 75, branches: 70, functions: 75, lines: 75 },
      },
    },
  },
})
