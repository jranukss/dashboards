import { defineConfig } from 'vitest/config'

// Timing budgets (T01.10), kept out of `npm test` so a busy machine can't fail it. Run: npm run perf.
export default defineConfig({
  // The verbose reporter prints each test's measured times; the default one hides a passing test's output.
  test: { name: 'perf', environment: 'node', include: ['**/*.perf.test.ts'], setupFiles: ['tests/node-setup.ts'], reporters: ['verbose'] },
})
