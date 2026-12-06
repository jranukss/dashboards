/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readyForAxe } from './ready-for-axe.ts'

// The /__ds "Session frame" section (T16.09). No data needed; the API is blocked (R-Q-3).
const section = '#ds-session-frame'

async function open(page: Page) {
  await page.route('**/api/**', (r) => r.abort())
  await page.goto('/__ds')
  await expect(page.locator(section)).toBeVisible()
}

// landmark-unique and region are off here only: the gallery repeats one component in many states, so several banners, navs and logs share a name. The component tests run axe on each state alone.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`T16.09 the Session frame section in ${colorScheme} has no axe violations`, async ({ page }) => {
    test.slow()
    await readyForAxe(page, colorScheme, () => open(page))
    const results = await new AxeBuilder({ page }).include(section).disableRules(['landmark-unique', 'landmark-no-duplicate-banner', 'landmark-banner-is-top-level']).analyze()
    expect(results.violations).toEqual([])
  })
}

test('T16.09 at 360 px nothing scrolls the page sideways, the header drops its switch under the title and the buttons fill the row', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  const header = page.locator(`${section} .cc-shead`).first()
  const title = (await header.locator('.cc-shead__titlerow').boundingBox())!
  const actions = (await header.locator('.cc-shead__actions').boundingBox())!
  expect(actions.y).toBeGreaterThanOrEqual(title.y + title.height)
  const composer = page.locator(`${section} .cc-composer`).first()
  const send = (await composer.locator('.cc-composer__send').boundingBox())!
  const box = (await composer.boundingBox())!
  expect(send.width).toBeGreaterThan(box.width * 0.8)
})

test('T16.09 Enter sends from the idle composer, Shift+Enter adds a line, and the gallery logs what was sent', async ({ page }) => {
  await open(page)
  const idle = page.locator(`${section} .ds-gallery__state`).filter({ hasText: 'Composer, idle' })
  const box = idle.getByRole('textbox', { name: 'Message to Claude' })
  await box.fill('first line')
  await box.press('Shift+Enter')
  await box.pressSequentially('second line')
  await expect(box).toHaveValue('first line\nsecond line')
  await box.press('Enter')
  await expect(idle.getByText(/^Sent: "first line\\nsecond line"/)).toBeVisible()
  await expect(box).toHaveValue('')
  await expect(box).toBeFocused()
})

test('T16.09 the mode pill opens on the checked item, arrows and Home and End move, Escape returns to the pill', async ({ page }) => {
  await open(page)
  const idle = page.locator(`${section} .ds-gallery__state`).filter({ hasText: 'Composer, idle' })
  const pill = idle.getByRole('button', { name: 'Ask, permission mode' })
  await pill.focus()
  await page.keyboard.press('Enter')
  // The gallery has other open menus; this one is the list labelled by the pill.
  const list = page.locator(`[role="menu"][aria-labelledby="${await pill.getAttribute('id')}"]`)
  const items = list.getByRole('menuitemradio')
  await expect(items).toHaveCount(4)
  await expect(list.getByRole('menuitemradio', { name: /^Ask/ })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(list.getByRole('menuitemradio', { name: /^Accept edits/ })).toBeFocused()
  await page.keyboard.press('End')
  await expect(list.getByRole('menuitemradio', { name: /^Plan/ })).toBeFocused()
  await page.keyboard.press('Home')
  await expect(list.getByRole('menuitemradio', { name: /^Ask/ })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(items).toHaveCount(0)
  await expect(pill).toBeFocused()
})

test('T16.09 the header title: the pen opens the field, Escape keeps the old title, blur saves the new one', async ({ page }) => {
  await open(page)
  const header = page.locator(`${section} .ds-gallery__state`).filter({ hasText: 'SessionHeader, idle' })
  await header.getByRole('button', { name: 'Edit title' }).click()
  const field = header.getByRole('textbox', { name: 'Session title' })
  await field.fill('Throw away')
  await field.press('Escape')
  await expect(header.getByRole('heading', { level: 1, name: 'Review the release notes' })).toBeVisible()
  await expect(header.getByRole('button', { name: 'Edit title' })).toBeFocused()
  await header.getByRole('button', { name: 'Edit title' }).click()
  await field.fill('Release notes, final')
  await page.keyboard.press('Tab')
  await expect(header.getByRole('heading', { level: 1, name: 'Release notes, final' })).toBeVisible()
})

test('T16.09 the accessible names a screen reader hears', async ({ page }) => {
  await open(page)
  const frame = page.locator(section)
  await expect(frame.getByRole('textbox', { name: 'Message to Claude' }).first()).toBeVisible()
  await expect(frame.getByRole('button', { name: 'Ask, permission mode' }).first()).toBeVisible()
  await expect(frame.getByRole('button', { name: 'Sonnet, model' }).first()).toBeVisible()
  await expect(frame.getByRole('radiogroup', { name: 'View' }).first()).toBeVisible()
  await expect(frame.getByRole('log', { name: 'Session messages' }).first()).toBeVisible()
  await expect(frame.getByRole('group', { name: 'Queued: Then update the changelog and the readme when the tests pass' }).first().getByRole('button', { name: 'Remove' })).toBeVisible()
})

test('T16.09 reduced motion: the working line does not pulse', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  const dot = page.locator(`${section} .cc-slog__work .cc-live`).first()
  expect(await dot.evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
})

test('T16.09 the long composer grows to 220 px and then scrolls inside', async ({ page }) => {
  await open(page)
  const long = page.locator(`${section} .ds-gallery__state`).filter({ hasText: 'Composer, long text' })
  const box = long.getByRole('textbox', { name: 'Message to Claude' })
  const h = (await box.boundingBox())!.height
  expect(h).toBeLessThanOrEqual(222)
  expect(await box.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
})

const rows = (page: Page, name: string) => page.locator(section).getByRole('group', { name })

test('T16.15 the paused rows: names, buttons, one edit at a time, Escape cancels without leaving the page', async ({ page }) => {
  await open(page)
  const frame = page.locator(section)
  const first = rows(page, 'Paused: Also rename the helper to parseRedirect')
  await expect(first.first().getByRole('button')).toHaveText(['Send', 'Edit', 'Remove'])
  await expect(frame.getByRole('button', { name: 'Resume: send 3 paused messages in order' }).first()).toBeVisible()
  await expect(frame.getByRole('button', { name: 'Remove all: remove 3 paused messages' }).first()).toBeVisible()
  await expect(frame.getByRole('group', { name: 'Queued: Thanks' }).first().getByRole('button')).toHaveText(['Edit', 'Remove'])
  const state = frame.locator('.ds-gallery__state', { hasText: 'Composer, one paused message' })
  await state.getByRole('button', { name: 'Edit' }).click()
  const box = state.getByRole('textbox', { name: 'Edit paused message' })
  await expect(box).toBeVisible()
  await expect(state.getByText('Save or cancel your edit first.')).toBeVisible()
  await expect(state.getByRole('button', { name: /^Resume/ })).toBeDisabled()
  await box.fill('')
  await expect(state.getByRole('button', { name: 'Save' })).toBeDisabled()
  await box.fill('one')
  await box.press('Shift+Enter')
  await box.pressSequentially('two')
  await expect(box).toHaveValue('one\ntwo')
  const url = page.url()
  await box.press('Escape')
  await expect(box).toBeHidden()
  expect(page.url()).toBe(url)
})

test('T16.15 every paused-row button is at least 44 px tall and a 360 px window does not scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page)
  const heights = await page.locator(`${section} .cc-composer__queue button`).evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))
  expect(heights.length).toBeGreaterThan(30)
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(44)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})
