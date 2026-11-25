import { realPageAxe } from './axe.ts'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { readyForAxe } from './ready-for-axe.ts'

const CANNOT_SAVE_REASON = "Can't save: Command Center's server isn't reachable."

// While the server is unreachable every saving button stays focusable and says why (T13.07, BUG-059).
const pages: Array<{ name: string; route: string; min: number; open?: (page: Page) => Promise<void> }> = [
  { name: 'Home', min: 0, route: '/' },
  { name: 'project board', min: 9, route: '/projects/p-playground' },
  { name: 'project Context', min: 4, route: '/projects/p-playground/context' },
  { name: 'General', min: 0, route: '/general' },
  { name: 'Due dates', min: 0, route: '/due' },
  { name: 'Weekly sync', min: 1, route: '/notebooks/weekly-sync' },
  { name: 'Settings', min: 1, route: '/settings' },
  // Start in Claude says C-CHAT-15 instead (T16.04): it is not counted here.
  { name: 'task drawer', min: 2, route: '/projects/p-playground?task=t-login-copy' },
  {
    name: 'Add task dialog',
    min: 1,
    route: '/projects/p-playground',
    open: async (page) => {
      await page.getByRole('button', { name: /^Add task/ }).first().click()
      await expect(page.getByRole('dialog')).toBeVisible()
    },
  },
]

for (const { name, route, min, open } of pages) {
  test(`T13.07 every saving control is reachable and described while unreachable: ${name}`, async ({ page }) => {
    test.setTimeout(180_000)
    const run = await startFixtureServer('default')
    try {
      await readyForAxe(page, 'light', () => page.goto(`${run.url}${route}`))
      await open?.(page)
      await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Playground/ }).waitFor()
      const sent: string[] = []
      page.on('request', (r) => r.method() !== 'GET' && r.url().includes('/api/') && sent.push(r.url()))
      await run.stop()
      await expect(page.getByRole('alert').filter({ hasText: "Can't reach Command Center's server." })).toBeVisible({ timeout: 20_000 })

      // Every button that carries the reason is aria-disabled, never natively disabled, and described by it.
      // A card grip is not a saving action: it keeps its own keyboard model and is only described by the reason (T06.02).
      // An open dialog or drawer traps Tab, so only what it holds can be reached.
      const scope = (await page.locator('[aria-modal="true"]').count()) > 0 ? '[aria-modal="true"] ' : ''
      const buttons = page.locator(`${scope}button[title="${CANNOT_SAVE_REASON}"]:not(.cc-task__grip):not([role="radio"]):not([inert] *):not([aria-hidden="true"] *)`)
      const grips = page.locator('button.cc-task__grip')
      const found = await buttons.count()
      expect(found).toBeGreaterThanOrEqual(min)
      for (let i = 0; i < found; i++) {
        const button = buttons.nth(i)
        await expect(button).toHaveJSProperty('disabled', false)
        await expect(button).toHaveAttribute('aria-disabled', 'true')
        const described = await button.evaluate((el) => (el.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' '))
        expect(described).toContain(CANNOT_SAVE_REASON)
      }

      for (let i = 0; i < (await grips.count()); i++) await expect(grips.nth(i)).toHaveAccessibleDescription(CANNOT_SAVE_REASON)

      // Tab reaches every one of them (a modal dialog keeps Tab inside itself, so the loop only runs over what is on the page).
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      const reached = new Set<number>()
      const total = await page.evaluate(() => document.querySelectorAll('button, a[href], input, select, textarea, [tabindex="0"]').length)
      for (let step = 0; step < total + 5 && reached.size < found; step++) {
        await page.keyboard.press('Tab')
        const index = await page.evaluate(([title, within]) => {
          const list = Array.from(document.querySelectorAll(`${within}button[title="${title}"]:not(.cc-task__grip):not([role="radio"]):not([inert] *):not([aria-hidden="true"] *)`))
          return list.indexOf(document.activeElement as Element)
        }, [CANNOT_SAVE_REASON, scope])
        if (index >= 0) {
          reached.add(index)
          // Pressing it does nothing: no request leaves the page.
          await page.keyboard.press('Enter')
          await page.keyboard.press('Space')
        }
      }
      expect([...reached].length).toBe(found)
      for (let i = 0; i < found; i++) await buttons.nth(i).click({ force: true })
      expect(sent).toEqual([])

      expect((await realPageAxe(page).analyze()).violations).toEqual([])
      await readyForAxe(page, 'dark', async () => {})
      expect((await realPageAxe(page).analyze()).violations).toEqual([])
    } finally {
      await run.stop().catch(() => {})
    }
  })
}
