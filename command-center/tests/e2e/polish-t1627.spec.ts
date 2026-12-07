import { expect, test, type Locator, type Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { realPageAxe } from './axe.ts'
import { readyForAxe } from './ready-for-axe.ts'

// T16.27 polish: Dialog footers at 360 px (BUG-116), the migrated waiting conversation (BUG-123), the gallery without desktop states (BUG-124), the disabled Choice cursor (BUG-130).
let run: Awaited<ReturnType<typeof startFixtureServer>>
let fixture: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeAll(async () => {
  run = await startFixtureServer('empty')
  fixture = await startFixtureServer('default')
  // One working session, so Stop background helper asks before it stops anything.
  const made = await fetch(`${run.url}/api/sessions`, { method: 'POST', headers: { origin: run.url, 'content-type': 'application/json' }, body: JSON.stringify({ owner: { kind: 'general' }, prompt: 'Hold #scenario:slow' }) })
  expect(made.status).toBe(201)
})
test.afterAll(async () => {
  await run?.stop().catch(() => {})
  await fixture?.stop().catch(() => {})
})

/** The desktop app's preload bridge, as far as the confirms need it: the buttons only show when `window.cc.helper` exists. */
async function withBridge(page: Page) {
  // The dialog scales in over 150 ms; reduced motion measures it at rest.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    ;(window as unknown as { cc: unknown }).cc = {
      helper: {
        restart: () => new Promise(() => {}),
        update: async () => ({ pending: true, sessions: 1 }),
        onUpdate: () => () => {},
        takeRestarted: async () => null,
        quitAndStop: () => new Promise(() => {}),
        cancelQuitAndStop: async () => {},
      },
      onCommand: () => () => {},
    }
  })
}

async function openConfirm(page: Page, which: 'stop' | 'quit') {
  await page.goto(`${run.url}/settings#machine`)
  await page.getByRole('button', { name: which === 'stop' ? 'Stop background helper' : 'Quit and stop Claude' }).click()
  return page.getByRole('alertdialog')
}

/** Left and right edges of the buttons against the footer's content box, and the shortest button. */
async function footBox(dialog: Locator) {
  return dialog.locator('.cc-dialog__foot').evaluate((foot) => {
    const style = getComputedStyle(foot)
    const box = foot.getBoundingClientRect()
    const left = box.left + parseFloat(style.paddingLeft)
    const right = box.right - parseFloat(style.paddingRight)
    const buttons = [...foot.querySelectorAll('.cc-btn')].map((b) => b.getBoundingClientRect())
    return {
      left,
      right,
      first: Math.min(...buttons.map((b) => b.left)),
      last: Math.max(...buttons.map((b) => b.right)),
      sideBySide:
        buttons.length === 2 &&
        Math.abs(buttons[0]!.top - buttons[1]!.top) <= 1 &&
        Math.abs(buttons[0]!.width - buttons[1]!.width) <= 1 &&
        buttons[0]!.right <= buttons[1]!.left,
      shortest: Math.min(...buttons.map((b) => b.height)),
      widest: Math.max(...buttons.map((b) => b.width)),
      content: right - left,
    }
  })
}

const confirms = [
  ['Stop background helper', 'stop'],
  ['Quit and stop Claude', 'quit'],
] as const

test.describe('narrow', () => {
  test.use({ viewport: { width: 360, height: 800 } })
  for (const [label, which] of confirms) {
    test(`T16.27 confirm buttons sit side by side at 360 px: ${label}`, async ({ page }) => {
      await withBridge(page)
      const dialog = await openConfirm(page, which)
      await expect(dialog).toBeVisible()
      const box = await footBox(dialog)
      expect(Math.abs(box.first - box.left)).toBeLessThanOrEqual(1)
      expect(Math.abs(box.last - box.right)).toBeLessThanOrEqual(1)
      expect(box.shortest).toBeGreaterThanOrEqual(44)
      expect(box.sideBySide, 'two equal buttons on one row').toBe(true)
    })
  }
  test('T16.27 confirm buttons sit side by side at 360 px: Restart helper', async ({ page }) => {
    await withBridge(page)
    await page.goto(`${run.url}/`)
    await page.getByRole('button', { name: 'Restart now' }).click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toBeVisible()
    const box = await footBox(dialog)
    expect(Math.abs(box.first - box.left)).toBeLessThanOrEqual(1)
    expect(Math.abs(box.last - box.right)).toBeLessThanOrEqual(1)
    expect(box.shortest).toBeGreaterThanOrEqual(44)
    expect(box.sideBySide, 'two equal buttons on one row').toBe(true)
  })
  for (const scheme of ['light', 'dark'] as const) {
    test(`T16.27 axe: the confirm at 360 px, ${scheme}`, async ({ page }) => {
      await withBridge(page)
      await readyForAxe(page, scheme, async () => {
        await page.goto(`${run.url}/settings#machine`)
      })
      await page.getByRole('button', { name: 'Stop background helper' }).click()
      const dialog = page.getByRole('alertdialog')
      await expect(dialog).toBeVisible()
      await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
      expect((await realPageAxe(page).analyze()).violations).toEqual([])
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
    })
    test(`T16.27 axe: a migrated waiting conversation, ${scheme}`, async ({ page }) => {
      await readyForAxe(page, scheme, async () => {
        await page.goto(`${fixture.url}/sessions/s-t-waiting`)
      })
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect((await realPageAxe(page).analyze()).violations).toEqual([])
    })
  }
})

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } })
  for (const [label, which] of confirms) {
    test(`T16.27 confirm buttons keep their widths on desktop: ${label}`, async ({ page }) => {
      await withBridge(page)
      const dialog = await openConfirm(page, which)
      await expect(dialog).toBeVisible()
      const box = await footBox(dialog)
      expect(box.widest).toBeLessThan(box.content / 2)
      expect(Math.abs(box.last - box.right)).toBeLessThanOrEqual(1)
      expect(box.first - box.left).toBeGreaterThan(box.content / 3)
    })
  }
})

test('T16.27 a migrated waiting conversation says Waiting for you', async ({ page }) => {
  await page.goto(`${fixture.url}/sessions/s-t-waiting`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('.cc-shead').getByText('Waiting for you')).toBeVisible()
  await expect(page.locator('.cc-prompt--docked')).toHaveCount(0)
})

test('T16.27 no desktop wording in the galleries', async ({ page }) => {
  await page.goto(`${fixture.url}/__ds`)
  await expect(page.locator('#ds-taskcard')).toBeVisible()
  await expect(page.locator('#ds-field')).toBeVisible()
  await expect(page.getByText(/desktop/i)).toHaveCount(0)
  await expect(page.getByText(/Launch pending/i)).toHaveCount(0)
})

test('T16.27 a disabled Choice shows not-allowed under the pointer', async ({ page }) => {
  await page.goto(`${fixture.url}/__ds`)
  const cursorAt = async (row: Locator) => {
    const box = (await row.boundingBox())!
    return page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x!, y!)!).cursor, [box.x + box.width / 2, box.y + box.height / 2])
  }
  const disabled = page.locator('.cc-choice--disabled').first()
  await disabled.scrollIntoViewIfNeeded()
  expect(await cursorAt(disabled)).toBe('not-allowed')
  const enabled = page.locator('.cc-choice:not(.cc-choice--disabled)').first()
  await enabled.scrollIntoViewIfNeeded()
  expect(await cursorAt(enabled)).toBe('pointer')
  const input = enabled.locator('input')
  const before = await input.isChecked()
  await enabled.click()
  expect(await input.isChecked()).toBe(!before)
})
