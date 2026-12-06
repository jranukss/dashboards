import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { launchApp } from './launch.ts'
import type { App } from './launch.ts'

// T20.10 (Windows CI): main posts OS notifications only on macOS and only with no window. `CC_TEST=1` records what main would post in `globalThis.__ccNotifications`
// instead of showing it, and `CC_NOTIFY_PLATFORM=darwin` makes this Windows run behave like the Mac as far as main's rule goes, so a recorded entry or its absence is the rule.
test.setTimeout(120_000)

const mainRecords = (app: App) => app.electron.evaluate(() => ((globalThis as { __ccNotifications?: unknown[] }).__ccNotifications ?? []).length)

/** The page's Notification API is replaced by a recorder that reports `granted`, as Electron does, so nothing real is shown. */
async function recordInPage(page: Page) {
  await page.evaluate(() => {
    const shown: string[] = []
    ;(window as unknown as { __shown: string[] }).__shown = shown
    class Spy {
      static permission = 'granted'
      static async requestPermission() {
        return 'granted'
      }
      onclick: (() => void) | null = null
      constructor(title: string) {
        shown.push(title)
      }
      close() {}
    }
    Object.defineProperty(window, 'Notification', { value: Spy, configurable: true })
  })
}
const shownInPage = (page: Page) => page.evaluate(() => (window as unknown as { __shown: string[] }).__shown)

async function withApp(env: Record<string, string>, body: (app: App) => Promise<void>) {
  const app = await launchApp({ store: 'default', env })
  try {
    await body(app)
  } finally {
    await app.stop()
  }
}

/** Turns Notifications On in Settings, then goes to General tasks (a page that is not the session's). */
async function switchOn(page: Page) {
  const origin = new URL(page.url()).origin
  await page.goto(`${origin}/settings`)
  const group = page.getByRole('radiogroup', { name: 'Notifications' })
  await group.getByRole('radio', { name: 'On' }).click()
  await expect(group.getByRole('radio', { name: 'On' })).toBeChecked()
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
  await page.goto(`${origin}/general`)
  await expect(page.getByRole('heading', { level: 1, name: 'General tasks' })).toBeVisible()
}

const ask = (page: Page) =>
  page.evaluate(async () => {
    const res = await fetch('/api/sessions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ owner: { kind: 'project', projectId: 'p-playground' }, title: 'Write onboarding checklist', prompt: 'Check it #scenario:permission' }) })
    return res.status
  })

test('T20.10 window minimised: main records none and the renderer\'s notification shows once (AC 4)', async () => {
  await withApp({ CC_NOTIFY_PLATFORM: 'darwin' }, async (app) => {
    await switchOn(app.page)
    await recordInPage(app.page)
    await app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize())
    expect(await ask(app.page)).toBe(201)
    await expect.poll(() => shownInPage(app.page), { timeout: 15_000 }).toEqual(['Claude needs an answer'])
    await app.page.waitForTimeout(1_500)
    expect(await shownInPage(app.page)).toEqual(['Claude needs an answer'])
    expect(await mainRecords(app)).toBe(0)
  })
})

test('T20.10 Windows (the real platform, no stand-in): main records none and the page shows its own once (AC 6)', async () => {
  await withApp({}, async (app) => {
    await switchOn(app.page)
    await recordInPage(app.page)
    expect(await ask(app.page)).toBe(201)
    await expect.poll(() => shownInPage(app.page), { timeout: 15_000 }).toEqual(['Claude needs an answer'])
    await app.page.waitForTimeout(1_500)
    expect(await mainRecords(app)).toBe(0)
  })
})
