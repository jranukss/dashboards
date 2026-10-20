import { defineConfig, devices } from '@playwright/test'
import { isolatedEnv } from './tests/isolated-env.ts'
import { runPort } from './tests/port.ts'

// Each run picks its own free port (unless CC_PORT says otherwise), so parallel worktrees never collide.
const port = await runPort()
const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results/e2e',
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  forbidOnly: true,
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npm run dev -- --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60_000,
    env: isolatedEnv(),
  },
})
