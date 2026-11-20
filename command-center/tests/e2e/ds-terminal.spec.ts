/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readyForAxe } from './ready-for-axe.ts'

// The /__ds "Terminal frame", "Startup notice" and AttentionPanel states (T16.11). No data needed; the API is blocked (R-Q-3).
const sections = ['#ds-terminal', '#ds-startupnotice', '#ds-attentionpanel']

async function open(page: Page) {
  await page.route('**/api/**', (r) => r.abort())
  await page.goto('/__ds')
  await expect(page.locator('#ds-terminal')).toBeVisible()
}

async function showNotices(page: Page) {
  await page.locator('#ds-startupnotice').getByRole('button', { name: 'Show the notices' }).click()
}

// The gallery repeats one component in many states and nests each whole-window `main` inside its own main, so these landmark rules are off here only; the component tests run axe on each state alone.
const galleryRules = ['landmark-unique', 'landmark-main-is-top-level', 'landmark-no-duplicate-main', 'region']

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T16.11 the terminal frame, startup notice and AttentionPanel states in ${colorScheme} have no axe violations`, async ({ page }) => {
    test.slow()
    await readyForAxe(page, colorScheme, async () => {
      await open(page)
      await showNotices(page)
    })
    for (const section of sections) {
      const results = await new AxeBuilder({ page }).include(section).disableRules(galleryRules).analyze()
      expect(results.violations, section).toEqual([])
    }
  })
}

test('T16.11 the screen group is named C-TERM-4 and described by C-TERM-5; the bar reads the keys', async ({ page }) => {
  await open(page)
  const frames = page.locator('#ds-terminal').getByRole('region', { name: 'Claude terminal' })
  const first = frames.first()
  await expect(first.locator('.cc-term__leave')).toHaveText('Ctrl+] or Ctrl+[ moves focus out of the terminal')
  const group = first.getByRole('group', { name: 'Terminal input and output', exact: true })
  await expect(group).toHaveAccessibleDescription('Press Control plus right bracket or Control plus left bracket to leave.')
  const mac = page.locator('#ds-terminal .cc-term__leave', { hasText: 'Cmd+] or Cmd+[' })
  await expect(mac).toHaveText('Cmd+] or Cmd+[ moves focus out of the terminal')
  await expect(page.locator('#ds-terminal').getByRole('group', { name: 'Terminal input and output' }).nth(3)).toHaveAccessibleDescription('Press Command plus right bracket or Command plus left bracket to leave.')
})

test('T16.11 the bar text meets 4.5:1 in light and dark', async ({ page }) => {
  await open(page)
  const contrast = () =>
    page.locator('#ds-terminal .cc-term__leave').first().evaluate((el) => {
      const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number)
      const lin = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
      const lum = ([r, g, b]: number[]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
      const bg = getComputedStyle(el.closest('.cc-term__bar')!).backgroundColor
      const [a, b] = [lum(parse(getComputedStyle(el).color)), lum(parse(bg))].sort((x, y) => y - x)
      return (a + 0.05) / (b + 0.05)
    })
  await page.emulateMedia({ colorScheme: 'light' })
  expect(await contrast()).toBeGreaterThanOrEqual(4.5)
  await page.emulateMedia({ colorScheme: 'dark' })
  expect(await contrast()).toBeGreaterThanOrEqual(4.5)
})

test('T16.11 the notices mount on a click and focus lands on a Try again button', async ({ page }) => {
  await open(page)
  const section = page.locator('#ds-startupnotice')
  await expect(section.getByRole('main')).toHaveCount(0)
  await showNotices(page)
  await expect(section.getByRole('main')).toHaveCount(4)
  await expect(section.locator('h1')).toHaveCount(4)
  await expect(page.locator(':focus')).toHaveText('Try again')
  await section.getByRole('button', { name: 'Toggle busy Try again' }).click()
  await expect(section.getByRole('button', { name: 'Try again', exact: true }).first()).toHaveAttribute('aria-busy', 'true')
  await section.getByRole('button', { name: 'Copy log path' }).first().click()
  await expect(section.locator('.ds-gallery__label')).toContainText('last call: onCopyPath')
})

test('T16.11 the Waiting rows carry Permission, Question and Stopped as words', async ({ page }) => {
  await open(page)
  const panel = page.locator('#ds-attentionpanel')
  const tags = panel.locator('.cc-attn__item .cc-tag')
  await expect(tags).toHaveText(['Permission', 'Question', 'Stopped'])
  await expect(tags.first().locator('svg')).toHaveAttribute('aria-hidden', 'true')
  await expect(panel.getByText('3 waiting')).toBeVisible()
  await expect(panel.getByText('Playground · Claude session')).toBeVisible()
})

test('T16.11 at 360 px nothing scrolls the page sideways, with a 300-character log path', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page)
  await showNotices(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  const path = page.locator('.cc-notice__path').last()
  expect(((await path.textContent()) ?? '').length).toBeGreaterThan(300)
  expect((await path.boundingBox())!.width).toBeLessThanOrEqual(360)
  const screen = page.locator('#ds-terminal .cc-term__screen').first()
  expect((await screen.boundingBox())!.height).toBeGreaterThanOrEqual(240)
})
