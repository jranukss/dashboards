import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { Task } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'

// A Due change made just before the drawer closes or the page reloads is kept (T06.10), and the Priority label matches the others.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>
let commands: string[] = []

test.beforeEach(async ({ page }) => {
  test.setTimeout(120_000)
  commands = []
  page.on('request', (r) => {
    if (r.url().includes('/api/commands')) commands.push(r.url())
  })
})

test.afterEach(async () => {
  await run?.stop().catch(() => {})
})

async function start(page: Page, viaBoard = false) {
  run = await startFixtureServer('default')
  if (viaBoard) {
    await page.goto(`${run.url}/projects/p-playground`)
    await page.locator('.cc-task', { hasText: 'Write onboarding checklist' }).getByRole('button', { name: /^Write onboarding checklist/ }).click()
  } else await page.goto(`${run.url}/projects/p-playground?task=t-onboarding`)
  await expect(page.getByRole('dialog', { name: 'Write onboarding checklist' })).toBeVisible()
}

const dueOf = async () => (await run.state()).tasks.find((t: Task) => t.id === 't-onboarding')!.due

// The fixture's Due is relative to the start time (tomorrow), so a fixed date can equal it on some days: pick one a week later.
const laterThan = (due: string) => {
  const d = new Date(`${due}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 7)
  return { iso: d.toISOString().slice(0, 10), label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) }
}

test('T06.10 Due changed in the same tick as Back is saved (AC 1)', async ({ page }) => {
  await start(page, true)
  const before = (await dueOf())!
  const next = laterThan(before)
  await page.getByLabel('Due', { exact: true }).evaluate((input: HTMLInputElement, value: string) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    set.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    history.back()
  }, next.iso)
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect.poll(dueOf).toBe(next.iso)
  await expect(page.locator('.cc-task', { hasText: 'Write onboarding checklist' })).toContainText(next.label)
  await page.reload()
  await expect(page.locator('.cc-task', { hasText: 'Write onboarding checklist' })).toContainText(next.label)
  expect(commands).toHaveLength(1)
})

test('T06.10 Due changed just before a reload is saved (AC 2)', async ({ page }) => {
  await start(page)
  const next = laterThan((await dueOf())!).iso
  await page.getByLabel('Due', { exact: true }).fill(next)
  await page.reload()
  await expect.poll(dueOf).toBe(next)
  await expect(page.getByLabel('Due', { exact: true })).toHaveValue(next)
})

test('T06.10 Escape reverts a Due change and Back then sends nothing (AC 3)', async ({ page }) => {
  await start(page, true)
  const before = await dueOf()
  const due = page.getByLabel('Due', { exact: true })
  await due.fill(laterThan(before!).iso)
  await page.keyboard.press('Escape')
  await expect(due).toHaveValue(before!)
  await page.goBack()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.waitForTimeout(800)
  expect(commands).toEqual([])
  expect(await dueOf()).toBe(before)
})

test('T06.10 Due put back to the saved date sends nothing on Back (AC 4)', async ({ page }) => {
  await start(page, true)
  const before = (await dueOf())!
  const due = page.getByLabel('Due', { exact: true })
  await due.fill(laterThan(before).iso)
  await due.fill(before)
  await page.goBack()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.waitForTimeout(800)
  expect(commands).toEqual([])
})

test('T06.10 the Priority label looks like the Due label (AC 6)', async ({ page }) => {
  await start(page)
  const style = (name: string) => page.getByText(name, { exact: true }).first().evaluate((el) => {
    const s = getComputedStyle(el)
    return { weight: s.fontWeight, size: s.fontSize }
  })
  expect(await style('Priority')).toEqual(await style('Due'))
  expect((await style('Due')).weight).toBe('600')
})
