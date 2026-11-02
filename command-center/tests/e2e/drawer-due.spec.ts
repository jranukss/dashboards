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

test('T06.10 Due changed in the same tick as Back is saved (AC 1)', async ({ page }) => {
  await start(page, true)
  const before = await dueOf()
  await page.getByLabel('Due', { exact: true }).evaluate((input: HTMLInputElement) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    set.call(input, '2026-11-20')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    history.back()
  })
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect.poll(dueOf).toBe('2026-11-20')
  expect(before).not.toBe('2026-11-20')
  await expect(page.locator('.cc-task', { hasText: 'Write onboarding checklist' })).toContainText('Nov 20')
  await page.reload()
  await expect(page.locator('.cc-task', { hasText: 'Write onboarding checklist' })).toContainText('Nov 20')
  expect(commands).toHaveLength(1)
})

test('T06.10 Due changed just before a reload is saved (AC 2)', async ({ page }) => {
  await start(page)
  await page.getByLabel('Due', { exact: true }).fill('2026-11-20')
  await page.reload()
  await expect.poll(dueOf).toBe('2026-11-20')
  await expect(page.getByLabel('Due', { exact: true })).toHaveValue('2026-11-20')
})

test('T06.10 Escape reverts a Due change and Back then sends nothing (AC 3)', async ({ page }) => {
  await start(page, true)
  const before = await dueOf()
  const due = page.getByLabel('Due', { exact: true })
  await due.fill('2026-11-20')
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
  await due.fill('2026-11-20')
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
