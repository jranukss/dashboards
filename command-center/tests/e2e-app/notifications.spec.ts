import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { appUnderTest } from './app.ts'

// T18.05 (BUG-095). In the app main grants the page's notification permission, so the stored Notifications switch decides.
// The window's Notification API is replaced by a recorder that reports `granted`, as Electron does, so nothing real is shown.

const app = appUnderTest()

async function recordNotifications(page: Page) {
  await page.evaluate(() => {
    const log = { shown: [] as string[], asked: 0 }
    ;(window as unknown as { __notes: typeof log }).__notes = log
    class Spy {
      static permission = 'granted'
      static async requestPermission() {
        log.asked++
        return 'granted'
      }
      onclick: (() => void) | null = null
      constructor(title: string) {
        log.shown.push(title)
      }
      close() {}
    }
    Object.defineProperty(window, 'Notification', { value: Spy, configurable: true })
  })
}
const notes = (page: Page) => page.evaluate(() => (window as unknown as { __notes: { shown: string[]; asked: number } }).__notes)

/** Starts a project session that asks for a permission, as the fake SDK does for `#scenario:permission`. */
const ask = (page: Page, title: string) =>
  page.evaluate(async (name) => {
    const res = await fetch('/api/sessions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ owner: { kind: 'project', projectId: 'p-playground' }, title: name, prompt: 'Check it #scenario:permission' }) })
    return res.status
  }, title)

test('T18.05 a fresh data folder: Notifications is Off and a question raises the toast but no OS notification; On raises one with no prompt (AC 3, 3b)', async () => {
  const { page } = app()
  const origin = new URL(page.url()).origin
  await page.goto(`${origin}/settings`)
  const group = page.getByRole('radiogroup', { name: 'Notifications' })
  await expect(group.getByRole('radio', { name: 'Off' })).toBeChecked()
  await recordNotifications(page)

  // Juan is on another page while Claude asks.
  await page.goto(`${origin}/general`)
  await expect(page.getByRole('heading', { level: 1, name: 'General tasks' })).toBeVisible()
  await recordNotifications(page)
  expect(await ask(page, 'First question')).toBe(201)
  await expect(page.getByRole('alert').filter({ hasText: /Claude needs/ })).toBeVisible({ timeout: 15_000 })
  await page.waitForTimeout(1_000)
  expect((await notes(page)).shown).toEqual([])

  // Turn it On in Settings: one save, the browser is not asked.
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Settings/ }).click()
  await recordNotifications(page)
  await group.getByRole('radio', { name: 'On' }).click()
  await expect(group.getByRole('radio', { name: 'On' })).toBeChecked()
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
  expect((await notes(page)).asked).toBe(0)

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'General tasks' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'General tasks' })).toBeVisible()
  await recordNotifications(page)
  expect(await ask(page, 'Second question')).toBe(201)
  await expect.poll(async () => (await notes(page)).shown, { timeout: 15_000 }).toEqual(['Claude needs an answer'])
})
