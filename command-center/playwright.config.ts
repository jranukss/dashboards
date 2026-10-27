import { defineConfig, devices } from '@playwright/test'
import { withFixtureEnv } from './tests/fixtures/sandbox.ts'
import { e2eWorkers } from './tests/e2e-workers.ts'
import { runPort } from './tests/port.ts'

// Each run picks its own free port (unless CC_PORT says otherwise), so parallel worktrees never collide.
const port = await runPort()
const baseURL = `http://127.0.0.1:${port}`
// Fresh temp copies of the fixture Claude folders for the server under test (R-Q-3). Its folder is
// written to CC_E2E_SANDBOX so Playwright's workers, which load this config again, reuse the copy.
const fixtures = withFixtureEnv(process.env.CC_E2E_SANDBOX)
process.env.CC_E2E_SANDBOX = fixtures.root

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results/e2e',
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  forbidOnly: true,
  // CC_E2E_WORKERS=2 keeps a run steady while another worktree is testing; unset or invalid means Playwright's default.
  workers: e2eWorkers(process.env.CC_E2E_WORKERS),
  expect: { timeout: 10_000 },
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npm run dev -- --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { ...fixtures.env, CC_PORT: String(port) },
  },
})
