import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'

// The General tasks page on the `default` fixture store (Pending: Kevin; In progress: Steven; Done: Book the team lunch)
// and on `empty`. Every test starts its own server, because adds and drops write to the store.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

test.afterEach(async () => {
  await run.stop().catch(() => {})
})

const lane = (page: Page, name: RegExp) => page.getByRole('region', { name })
const titles = (where: Locator) => where.locator('.cc-task__titletext').allTextContents()
const card = (where: Locator, title: string) => where.locator('.cc-task', { hasText: title })
const KEVIN = 'Give Kevin feedback about undocumented Jira tickets'

async function open(store: 'default' | 'empty', page: Page) {
  test.setTimeout(120_000)
  run = await startFixtureServer(store)
  await page.goto(`${run.url}/general`)
  await expect(page.getByRole('heading', { level: 1, name: 'General tasks' })).toBeVisible()
}

test('T06.06 empty board, one Add task', async ({ page }) => {
  await open('empty', page)
  await expect(page.getByRole('region')).toHaveCount(3)
  await expect(lane(page, /^Pending/)).toBeVisible()
  await expect(lane(page, /^In progress/)).toBeVisible()
  await expect(lane(page, /^Done/)).toBeVisible()
  const pending = lane(page, /^Pending/)
  await expect(pending.getByRole('heading', { name: 'No general tasks yet' })).toBeVisible()
  await expect(pending.getByText("Things that don't belong to a project.")).toBeVisible()
  // One Add task in the board, and no second Add row in the lane.
  await expect(page.locator('.cc-board').getByRole('button', { name: /^Add/ })).toHaveCount(1)
  await expect(page.locator('.cc-board').getByRole('button', { name: 'Add task', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add task to General tasks' })).toHaveCount(0)
  await expect(page.getByText('Drag cards to reorder or move them', { exact: true })).toBeVisible()
})

test('T06.06 a task added with No project lands at the bottom of Pending, and on no project board', async ({ page }) => {
  await open('default', page)
  await page.getByRole('main').getByRole('button', { name: 'Add task', exact: true }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Add task' })
  await expect(dialog.getByLabel('Project')).toHaveValue('')
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Plan the offsite')
  await dialog.getByRole('button', { name: 'Add task', exact: true }).click()
  await expect(dialog).toBeHidden()
  const pending = lane(page, /^Pending/)
  await expect.poll(async () => (await titles(pending)).at(-1)).toBe('Plan the offsite')
  expect(await titles(pending)).toEqual([KEVIN, 'Plan the offsite'])
  const saved = (await run.state()).tasks.find((t) => t.title === 'Plan the offsite')!
  expect(saved.projectId).toBeUndefined()
  await page.goto(`${run.url}/projects/p-playground`)
  await expect(page.getByRole('heading', { level: 1, name: 'Playground' })).toBeVisible()
  await expect(page.getByText('Plan the offsite')).toHaveCount(0)
})

test('T06.06 @drag Pending to Done persists', async ({ page }) => {
  await open('default', page)
  const pending = lane(page, /^Pending/)
  const done = lane(page, /^Done/)
  const source = card(pending, KEVIN)
  const target = card(done, 'Book the team lunch')
  await expect(target).toBeVisible()
  const from = (await source.boundingBox())!
  const to = (await target.boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + from.width / 2 + 8, from.y + from.height / 2 + 8, { steps: 4 })
  await page.mouse.move(to.x + to.width / 2, to.y + 6, { steps: 30 })
  await page.mouse.up()

  await expect.poll(() => titles(done)).toEqual([KEVIN, 'Book the team lunch'])
  await expect(page.getByText(`Moved “${KEVIN}” to Done`)).toBeVisible()
  await expect.poll(async () => (await run.state()).tasks.find((t) => t.id === 't-kevin')?.status).toBe('done')
  await page.reload()
  await expect(card(lane(page, /^Done/), KEVIN)).toBeVisible()
  expect(await titles(lane(page, /^Done/))).toEqual([KEVIN, 'Book the team lunch'])
  expect(await titles(lane(page, /^Pending/))).toEqual([])
})

test('T06.06 @drag the grip Move menu moves a general task, and only three lanes are offered', async ({ page }) => {
  await open('default', page)
  await card(lane(page, /^Pending/), KEVIN).locator('.cc-task__grip').click()
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Move to top', 'Move up', 'Move down', 'Move to bottom', 'In progress', 'Done'])
  await page.getByRole('menuitem', { name: 'In progress' }).click()
  await expect.poll(() => titles(lane(page, /^In progress/))).toEqual([KEVIN, 'Help Steven understand the Agent SDK'])
})

test('T06.06 no Start in Claude, and no Waiting or In review lanes', async ({ page }) => {
  await open('default', page)
  await expect(card(lane(page, /^Pending/), KEVIN)).toBeVisible()
  await expect(page.getByRole('button', { name: /Start in Claude/ })).toHaveCount(0)
  await expect(page.getByRole('region', { name: /^(Waiting for you|In review)/ })).toHaveCount(0)
  await expect(page.locator('.cc-task__project')).toHaveCount(0)
  // Only a task with a conversation has an action (T08.02): Steven's Open conversation.
  await expect(page.locator('.cc-task__actions')).toHaveCount(1)
})

test('T06.06 the Pending Add row is named Add task to General tasks and reads Add task', async ({ page }) => {
  await open('default', page)
  const pending = lane(page, /^Pending/)
  await expect(card(pending, KEVIN)).toBeVisible()
  const row = pending.getByRole('button', { name: 'Add task to General tasks', exact: true })
  await expect(row).toBeVisible()
  await expect(row).toHaveText('Add task')
  await expect(row).toHaveClass(/cc-lane__add/)
  // The only other Add task is the header's, outside the board.
  await expect(page.locator('.cc-board').getByRole('button', { name: /^Add task/ })).toHaveCount(1)
})

test('T06.06 a general task with a conversation shows the Claude tag and Open conversation (T08.02), and one without shows neither', async ({ page }) => {
  await open('default', page)
  const steven = card(lane(page, /^In progress/), 'Help Steven understand the Agent SDK')
  await expect(steven).toBeVisible()
  await expect(steven.getByText('Claude', { exact: true })).toBeVisible()
  await expect(steven.getByRole('button', { name: 'Open conversation' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Open conversation/ })).toHaveCount(1)
  await expect(page.getByRole('alert')).toHaveCount(0)
})
