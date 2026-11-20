/** The `app` fixture for app specs: a launched app on the `default` store, stopped after the test (T14.03). */
import { test as base } from '@playwright/test'
import { launchApp } from './launch.ts'
import type { App } from './launch.ts'

export { expect } from '@playwright/test'

export const test = base.extend<{ app: App }>({
  app: async ({}, use) => {
    const app = await launchApp({ store: 'default' })
    await use(app)
    await app.stop()
  },
})
