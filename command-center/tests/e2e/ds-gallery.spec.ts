/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// The /__ds gallery sections for the T03.02 atoms. No data needed; the prototype API is blocked (R-Q-3).
const sections = ['icon', 'button', 'iconbutton', 'statusbadge', 'tag', 'colordot', 'livedot', 'kbd']

async function open(page: Page) {
  await page.route('**/api/**', (r) => r.abort())
  await page.goto('/__ds')
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T03.02 atom sections in ${colorScheme} have no axe violations`, async ({ page }) => {
    test.slow()
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await open(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
    await page.evaluate(() => document.fonts.ready)
    for (const s of sections) {
      const section = page.locator(`#ds-${s}`)
      await expect(section).toBeVisible()
      const results = await new AxeBuilder({ page }).include(`#ds-${s}`).analyze()
      expect(results.violations, `#ds-${s}`).toEqual([])
    }
  })
}

test('T03.02 LiveDot is steady with a ring; pulse runs 3 × 1.6 s', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page)
  const steady = page.locator('#ds-livedot .cc-live:not(.cc-live--pulse)').first()
  await expect(steady).toHaveCSS('animation-name', 'none')
  expect(await steady.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(/3px/)
  const pulse = page.locator('#ds-livedot .cc-live--pulse').first()
  await expect(pulse).toHaveCSS('animation-name', 'cc-pulse')
  await expect(pulse).toHaveCSS('animation-duration', '1.6s')
  await expect(pulse).toHaveCSS('animation-iteration-count', '3')
})

test('T03.02 under reduced motion no LiveDot animates (negative)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  const dots = page.locator('#ds-livedot .cc-live')
  await expect(dots.first()).toBeVisible()
  expect(await dots.count()).toBeGreaterThan(2)
  for (const dot of await dots.all()) await expect(dot).toHaveCSS('animation-name', 'none')
})

test('T03.02 Replay pulse remounts the dots so the pulse runs again', async ({ page }) => {
  await open(page)
  const marked = () => page.locator('[data-testid="ds-livedot-pulse"] .cc-live').first().evaluate((el) => (el as HTMLElement & { seen?: boolean }).seen === true)
  await page.locator('[data-testid="ds-livedot-pulse"] .cc-live').first().evaluate((el) => ((el as HTMLElement & { seen?: boolean }).seen = true))
  expect(await marked()).toBe(true)
  await page.getByRole('button', { name: 'Replay pulse' }).click()
  expect(await marked()).toBe(false)
})

test('T03.02 a loading Button is busy and a click does nothing', async ({ page }) => {
  await open(page)
  const busy = page.locator('#ds-button').getByRole('button', { name: 'Start in Claude' }).and(page.locator('[aria-busy="true"]'))
  // aria-disabled makes Playwright wait for the button to be enabled; force sends the real clicks anyway.
  await busy.click({ force: true })
  await busy.click({ force: true })
  await expect(page.locator('#ds-button')).toContainText('clicks counted: 0')
})

test('T03.02 Buttons and IconButtons show a 2 px focus ring and md is 44 px tall', async ({ page }) => {
  await open(page)
  const close = page.locator('#ds-iconbutton').getByRole('button', { name: 'Close' })
  await close.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  await expect(close).toHaveCSS('outline-style', 'solid')
  await expect(close).toHaveCSS('outline-width', '2px')
  expect((await close.boundingBox())!.height).toBe(44)
  const md = page.locator('#ds-button').getByRole('button', { name: 'Button md' }).first()
  await md.focus()
  expect((await md.boundingBox())!.height).toBe(44)
})

test('T03.02 --chip-size replaces --control-xs at 22 px (negative)', async ({ page }) => {
  await open(page)
  const tokens = await page.evaluate(() => {
    const css = getComputedStyle(document.documentElement)
    return { chip: css.getPropertyValue('--chip-size').trim(), old: css.getPropertyValue('--control-xs').trim() }
  })
  expect(tokens).toEqual({ chip: '22px', old: '' })
  for (const sel of ['#ds-statusbadge .cc-badge', '#ds-tag .cc-tag', '#ds-kbd .cc-kbd']) {
    await expect(page.locator(sel).first()).toHaveCSS('height', '22px')
  }
})

/** Holds the mouse down on a button and returns its computed transform while pressed. */
async function pressedTransform(page: Page, name: string) {
  const button = page.locator('#ds-button').getByRole('button', { name })
  await button.hover()
  await page.mouse.down()
  // Read after the 100 ms press transition has had time to finish.
  await page.waitForTimeout(300)
  const transform = await button.evaluate((el) => getComputedStyle(el).transform)
  await page.mouse.up()
  return { button, transform }
}

test('T03.02 a Button press moves 1px with motion allowed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page)
  const { transform } = await pressedTransform(page, 'Try me')
  expect(transform).toBe('matrix(1, 0, 0, 1, 0, 1)')
})

test('T03.13 under reduced motion a Button press does not move and no transition runs; spinners turn slowly (negative, QAT03.02-01)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  const { button, transform } = await pressedTransform(page, 'Try me')
  expect(transform).toBe('none')
  await expect(button).toHaveCSS('transition-duration', '0s')
  const close = page.locator('#ds-iconbutton').getByRole('button', { name: 'Close' })
  await close.hover()
  await page.mouse.down()
  await page.waitForTimeout(300)
  expect(await close.evaluate((el) => getComputedStyle(el).transform)).toBe('none')
  await page.mouse.up()
  await expect(page.locator('#ds-button .cc-spin').first()).toHaveCSS('animation-duration', '2.4s')
  await expect(page.locator('#ds-iconbutton .cc-btn--spinning .cc-icon')).toHaveCSS('animation-duration', '2.4s')
})

test('T03.02 an overflowing Tag is cut with an ellipsis and keeps its full text in title', async ({ page }) => {
  await open(page)
  const text = page.locator('#ds-tag .cc-tag[title$="CLAUDE.md"] .cc-tag__text')
  await expect(text).toHaveCSS('text-overflow', 'ellipsis')
  expect(await text.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  await expect(page.locator('#ds-tag .cc-tag[title$="CLAUDE.md"]')).toHaveAttribute('title', 'docs/architecture/decisions/CLAUDE.md')
})

// The T03.03 atoms.
const inputSections = ['textinput', 'textarea', 'select', 'swatch', 'dateinput', 'skeleton']

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T03.03 input atom sections in ${colorScheme} have no axe violations`, async ({ page }) => {
    test.slow()
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await open(page)
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
    await page.evaluate(() => document.fonts.ready)
    for (const s of inputSections) {
      await expect(page.locator(`#ds-${s}`)).toBeVisible()
      const results = await new AxeBuilder({ page }).include(`#ds-${s}`).analyze()
      expect(results.violations, `#ds-${s}`).toEqual([])
    }
  })
}

const danger = (page: Page) =>
  page.evaluate(() => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--danger)'
    document.body.append(probe)
    const c = getComputedStyle(probe).color
    probe.remove()
    return c
  })

test('T03.03 the invalid TextInput, TextArea, Select and DateInput have aria-invalid and the danger border', async ({ page }) => {
  await open(page)
  const red = await danger(page)
  for (const name of ['Project name', 'Instructions', 'Client', 'Due (invalid)']) {
    const control = page.getByLabel(name, { exact: true })
    await expect(control).toHaveAttribute('aria-invalid', 'true')
    await expect(control).toHaveCSS('border-top-color', red)
  }
  const title = page.getByLabel('Project name', { exact: true })
  await title.fill('Acme')
  await expect(title).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByLabel('Title', { exact: true })).not.toHaveAttribute('aria-invalid')
})

test('T03.03 inputs, Select, Swatch and Clear show the 2 px focus ring; inputs and swatches are 44 px', async ({ page }) => {
  await open(page)
  const targets = [
    page.getByLabel('Title', { exact: true }),
    page.getByLabel('Details', { exact: true }),
    page.getByLabel('Move to', { exact: true }),
    page.locator('#ds-swatch').getByRole('radio', { name: 'Teal' }).first(),
    page.getByLabel('Due', { exact: true }),
    page.locator('#ds-dateinput').getByRole('button', { name: 'Clear due date' }).first(),
  ]
  for (const t of targets) {
    await t.focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(t).toBeFocused()
    await expect(t).toHaveCSS('outline-style', 'solid')
    await expect(t).toHaveCSS('outline-width', '2px')
  }
  for (const t of [targets[0], targets[2], targets[3], targets[4]]) expect((await t.boundingBox())!.height).toBe(44)
  expect((await targets[3].boundingBox())!.width).toBe(44)
})

test('T03.03 the selected Swatch shows the ring and the check; Space moves the choice', async ({ page }) => {
  await open(page)
  const teal = page.locator('#ds-swatch').getByRole('radio', { name: 'Teal' })
  const rose = page.locator('#ds-swatch').getByRole('radio', { name: 'Rose' })
  await expect(teal).toHaveAttribute('aria-checked', 'true')
  expect(await teal.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(/0px 0px 0px 2px.*0px 0px 0px 4px/)
  await expect(teal.locator('svg')).toBeVisible()
  await expect(rose).toHaveCSS('box-shadow', 'none')
  await rose.focus()
  await page.keyboard.press('Space')
  await expect(rose).toHaveAttribute('aria-checked', 'true')
  await expect(teal).toHaveAttribute('aria-checked', 'false')
  await expect(teal).toHaveCSS('box-shadow', 'none')
  await expect(page.locator('#ds-swatch')).toContainText('selected: rose')
  const archived = page.getByRole('radiogroup', { name: 'Color (archived)' }).getByRole('radio')
  for (const r of await archived.all()) await expect(r).toBeDisabled()
})

test('T03.03 DateInput: picking a date and pressing Clear due date empties it; with no date Clear is disabled (AC 5)', async ({ page }) => {
  await open(page)
  const due = page.getByLabel('Due', { exact: true })
  const clear = page.locator('#ds-dateinput').getByRole('button', { name: 'Clear due date' }).first()
  await expect(due).toHaveAttribute('type', 'date')
  await due.fill('2026-11-05')
  await expect(page.locator('#ds-dateinput')).toContainText('value: 2026-11-05')
  await expect(clear).toBeEnabled()
  await clear.click()
  await expect(due).toHaveValue('')
  await expect(clear).toBeDisabled()
  await expect(due).toBeFocused()
  await expect(page.locator('#ds-dateinput')).toContainText('value: none')
  // Typed with the keyboard, in the native field's own order (Chromium, en-US: month, day, year).
  await due.focus()
  await page.keyboard.type('12252026')
  await expect(due).toHaveValue('2026-12-25')
  await expect(clear).toBeEnabled()
  const empty = page.getByLabel('Due date', { exact: true })
  await expect(empty).toHaveValue('')
  await expect(empty.locator('xpath=..').getByRole('button', { name: 'Clear due date' })).toBeDisabled()
  const archived = page.getByLabel('Due (archived)', { exact: true })
  await expect(archived).toBeDisabled()
  await expect(archived.locator('xpath=..').getByRole('button', { name: 'Clear due date' })).toBeDisabled()
})

test('T03.03 TextArea and TextInput overflow scroll inside; the new tokens hold their values', async ({ page }) => {
  await open(page)
  const area = page.getByLabel('Long details', { exact: true })
  expect(await area.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  const path = page.getByLabel('Folder path', { exact: true })
  expect(await path.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  await expect(area).toHaveCSS('padding-top', '10px')
  await expect(page.locator('#ds-skeleton .cc-skel').nth(1)).toHaveCSS('row-gap', '8px')
})

test('T03.03 Skeleton shimmers 3 × 1.6 s and is hidden inside a busy region', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page)
  const region = page.getByRole('region', { name: 'Loading tasks' })
  await expect(region).toHaveAttribute('aria-busy', 'true')
  for (const skel of await region.locator('.cc-skel').all()) await expect(skel).toHaveAttribute('aria-hidden', 'true')
  const bar = region.locator('.cc-skel__bar').first()
  await expect(bar).toHaveCSS('animation-name', 'cc-skel')
  await expect(bar).toHaveCSS('animation-duration', '1.6s')
  await expect(bar).toHaveCSS('animation-iteration-count', '3')
})

test('T03.03 under reduced motion no Skeleton shimmers (negative)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  const bars = page.locator('#ds-skeleton .cc-skel__bar')
  await expect(bars.first()).toBeVisible()
  expect(await bars.count()).toBeGreaterThan(4)
  for (const bar of await bars.all()) await expect(bar).toHaveCSS('animation-name', 'none')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T03.14 row, card and chat sections in ${colorScheme} have no axe violations`, async ({ page }) => {
    test.slow()
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await open(page)
    await page.evaluate(() => document.fonts.ready)
    for (const s of ['meetingrow', 'duerow', 'taskcard', 'chatmessage']) {
      await expect(page.locator(`#ds-${s}`)).toBeVisible()
      const results = await new AxeBuilder({ page }).include(`#ds-${s}`).analyze()
      expect(results.violations, `#ds-${s}`).toEqual([])
    }
  })
}

test('T03.14 long text clamps by CSS and the date block never wraps', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page)
  const date = page.locator('#ds-duerow .cc-due__date', { hasText: 'Wednesday · Sept' })
  await expect(date).toHaveCSS('white-space', 'nowrap')
  expect((await date.boundingBox())!.width).toBeGreaterThanOrEqual(56)
  const plain = page.locator('#ds-meetingrow .cc-meet:not(.cc-meet--next) .cc-meet__title', { hasText: 'Quarterly planning workshop for the customer portal single sign-on and billing rewrite with the whole platform team (Q4)' })
  await expect(plain).toHaveCSS('-webkit-line-clamp', '2')
  const callout = page.locator('#ds-meetingrow .cc-meet--next .cc-meet__title', { hasText: '(Q4)' })
  expect(await callout.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true)
  const title = page.locator('#ds-taskcard .cc-task__titletext[title^="Migrate every customer account to the new single sign-on provider and keep the old login working until the cut-over date is agreed with the support team and the"]')
  await expect(title).toHaveCSS('-webkit-line-clamp', '3')
  const question = page.locator('#ds-taskcard .cc-task__questiontext').last()
  await expect(question).toHaveCSS('-webkit-line-clamp', '3')
  expect(await question.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
})

test('T03.14 a ChatMessage with a wide code block takes Tab and scrolls with the arrow keys', async ({ page }) => {
  await open(page)
  const region = page.getByRole('region', { name: "Assistant's message with code; use arrow keys to scroll" })
  await region.focus()
  await expect(region).toBeFocused()
  expect(await region.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => region.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
  const plain = page.locator('#ds-chatmessage .cc-msg__bubble:not([tabindex])').first()
  await expect(plain).toBeVisible()
})

test('T03.16 a You bubble that scrolls is named Your message with code, never the possessive of You', async ({ page }) => {
  await open(page)
  await expect(page.getByRole('region', { name: 'Your message with code; use arrow keys to scroll' }).first()).toBeAttached()
  await expect(page.getByRole('region', { name: /You's message/ })).toHaveCount(0)
})

test('T03.13 a long Tag with an icon keeps the icon whole and cuts only the text (AC 1)', async ({ page }) => {
  await open(page)
  const tag = page.locator('#ds-tag .cc-tag[title^="Due Tuesday"]')
  const box = await tag.boundingBox()
  const parent = await tag.locator('xpath=..').boundingBox()
  expect(box!.width).toBeLessThanOrEqual(parent!.width)
  const icon = await tag.locator('svg').boundingBox()
  expect(icon!.width).toBe(12)
  expect(await tag.locator('.cc-tag__text').evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
})

test('T03.13 a read-only Select is focusable and a click or arrow key does not change it; a disabled one looks different (AC 4)', async ({ page }) => {
  await open(page)
  const ro = page.getByLabel('Project (archived)', { exact: true })
  await expect(ro).toHaveAttribute('aria-readonly', 'true')
  await ro.focus()
  await expect(ro).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('g')
  await ro.click()
  await expect(ro).toHaveValue('Acme')
  await expect(ro).toBeFocused()
  await expect(ro).toHaveCSS('background-image', 'none')
  const off = page.getByLabel('Terminal', { exact: true })
  await expect(off).toBeDisabled()
  expect(await off.evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('gradient')
  await page.keyboard.press('Tab')
  await expect(ro).not.toBeFocused()
})

test('T03.13 DateInput: Clear by Enter empties the field and moves focus to it (AC 5)', async ({ page }) => {
  await open(page)
  const due = page.getByLabel('Due', { exact: true })
  await due.fill('2026-11-05')
  const clear = page.locator('#ds-dateinput').getByRole('button', { name: 'Clear due date' }).first()
  await clear.focus()
  await page.keyboard.press('Enter')
  await expect(due).toHaveValue('')
  await expect(clear).toBeDisabled()
  await expect(due).toBeFocused()
})

test('T03.13 a disabled Segmented keeps its check and uses no opacity on text (AC 6)', async ({ page }) => {
  await open(page)
  const group = page.getByRole('radiogroup', { name: 'Priority (archived)' })
  const on = group.getByRole('radio', { name: 'High' })
  await expect(on).toHaveAttribute('aria-checked', 'true')
  await expect(on.locator('svg')).toBeVisible()
  await expect(on).toHaveCSS('box-shadow', 'none')
  await expect(on).toHaveCSS('opacity', '1')
  await expect(group.getByRole('radio', { name: 'Low' })).toHaveCSS('cursor', 'not-allowed')
})

test('T03.13 a Combobox in an invalid Field has aria-invalid and the error as its description (AC 7)', async ({ page }) => {
  await open(page)
  const box = page.getByRole('combobox', { name: 'Project (invalid)' })
  await expect(box).toHaveAttribute('aria-invalid', 'true')
  await expect(box).toHaveAttribute('aria-describedby', 'ds-cb-invalid-error')
  await expect(box).toHaveCSS('border-top-color', 'rgb(194, 51, 27)')
})

// T03.12: the Menu list is drawn on the body and placed from the button's rect.
async function inside(page: Page, locator: ReturnType<Page['locator']>) {
  const box = (await locator.boundingBox())!
  const view = page.viewportSize()!
  expect(box.x).toBeGreaterThanOrEqual(8 - 0.5)
  expect(box.y).toBeGreaterThanOrEqual(8 - 0.5)
  expect(box.x + box.width).toBeLessThanOrEqual(view.width - 8 + 0.5)
  expect(box.y + box.height).toBeLessThanOrEqual(view.height - 8 + 0.5)
}

for (const size of [{ width: 1280, height: 500 }, { width: 360, height: 640 }]) {
  test(`T03.12 a Menu near the bottom of a ${size.width}x${size.height} window opens fully inside it`, async ({ page }) => {
    await page.setViewportSize(size)
    await open(page)
    const button = page.getByRole('button', { name: 'Menu in a scrolling container' })
    await button.evaluate((el) => el.scrollIntoView({ block: 'end' }))
    await button.click()
    const list = page.getByRole('menu', { name: 'Menu in a scrolling container' })
    await expect(list).toBeVisible()
    await inside(page, list)
    expect(await list.evaluate((el) => el.closest('.cc-menu__portal')?.parentElement?.tagName === 'MAIN' && !el.closest('.ds-gallery__scroller'))).toBe(true)
  })

  test(`T03.12 a Menu at the right edge stays 8 px inside a ${size.width}x${size.height} window`, async ({ page }) => {
    await page.setViewportSize(size)
    await open(page)
    const button = page.getByRole('button', { name: 'Menu at the right edge' })
    await button.scrollIntoViewIfNeeded()
    await button.click()
    const list = page.getByRole('menu', { name: 'Menu at the right edge' })
    await inside(page, list)
    const [l, b] = [(await list.boundingBox())!, (await button.boundingBox())!]
    expect(b.x + b.width).toBeGreaterThan(size.width - 80)
    expect(l.x + l.width).toBeLessThanOrEqual(b.x + b.width + 1)
  })
}

test('T03.12 a window resize while a Menu is open keeps it attached and inside the window', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 })
  await open(page)
  const button = page.getByRole('button', { name: 'Menu at the right edge' })
  await button.scrollIntoViewIfNeeded()
  await button.click()
  const list = page.getByRole('menu', { name: 'Menu at the right edge' })
  await page.setViewportSize({ width: 600, height: 400 })
  await button.scrollIntoViewIfNeeded()
  await expect(list).toBeVisible()
  await inside(page, list)
  const [l, b] = [(await list.boundingBox())!, (await button.boundingBox())!]
  expect(Math.abs(l.x + l.width - (b.x + b.width)) < 2 || Math.abs(l.x - b.x) < 2).toBe(true)
})

test('T03.12 scrolling the page with a Menu open keeps it attached to its button', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 })
  await open(page)
  const button = page.getByRole('button', { name: 'Menu at the right edge' })
  await button.scrollIntoViewIfNeeded()
  await button.click()
  const list = page.getByRole('menu', { name: 'Menu at the right edge' })
  await page.mouse.wheel(0, 40)
  await expect.poll(async () => {
    const [l, b] = [(await list.boundingBox())!, (await button.boundingBox())!]
    return Math.min(Math.abs(l.y - (b.y + b.height + 4)), Math.abs(l.y + l.height - (b.y - 4)))
  }).toBeLessThan(2)
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T03.12 the open Menu uses the ${colorScheme} tokens and has no axe violations`, async ({ page }) => {
    test.slow()
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await open(page)
    await page.evaluate(() => document.fonts.ready)
    const button = page.getByRole('button', { name: 'Menu at the right edge' })
    await button.scrollIntoViewIfNeeded()
    await button.click()
    const list = page.getByRole('menu', { name: 'Menu at the right edge' })
    const bg = await list.evaluate((el) => getComputedStyle(el).backgroundColor)
    const token = await page.evaluate(() => {
      const probe = document.createElement('i')
      probe.style.background = 'var(--overlay)'
      document.body.append(probe)
      const c = getComputedStyle(probe).backgroundColor
      probe.remove()
      return c
    })
    expect(bg).toBe(token)
    const results = await new AxeBuilder({ page }).include('.cc-menu__portal').analyze()
    expect(results.violations).toEqual([])
  })
}
