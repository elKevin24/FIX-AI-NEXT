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
      thresholds: {
        statements: 35,
        branches: 25,
        functions: 35,
        lines: 35,
      },
    },
  },
})
