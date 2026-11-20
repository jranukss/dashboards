import { defineConfig } from '@playwright/test'
import { e2eWorkers } from './tests/e2e-workers.ts'

// The Electron app on fixture data (T14.03). Each test launches its own app, with its own temp data
// folder and control pipe, so tests may run side by side. `npm run e2e:app` builds out/ first when it is stale.
export default defineConfig({
  testDir: 'tests/e2e-app',
  testMatch: '**/*.spec.ts',
  outputDir: 'test-results/e2e-app',
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-app' }]],
  forbidOnly: true,
  workers: e2eWorkers(process.env.CC_E2E_WORKERS),
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: { trace: 'retain-on-failure' },
})
