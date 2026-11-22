import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'

// Timing budgets live in *.perf.test.ts and run only with `npm run perf` (vitest.perf.config.ts).
const exclude = [...configDefaults.exclude, '**/*.perf.test.ts']

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'node', environment: 'node', include: ['shared/**/*.test.ts', 'server/**/*.test.ts', 'host/**/*.test.ts', 'electron/**/*.test.ts', 'build/**/*.test.ts', 'tests/**/*.test.ts'], exclude, setupFiles: ['tests/node-setup.ts'] } },
      {
        plugins: [react()],
        test: { name: 'jsdom', environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'], exclude, setupFiles: ['src/test-setup.ts'] },
      },
    ],
  },
})
