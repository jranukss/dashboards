import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { makeSandbox, removeSandbox } from '../fixtures/sandbox.ts'

// The `default` store with the stub claude (ADR-011). The stub answers the parser's schema call with the `#reply:<json>` in the
// sentence, so each test scripts what "Claude understood". Each test has its own server: each one adds, sends or unarchives something.
let run: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeEach(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
})

test.afterEach(async () => {
  await run.stop()
})

const scripted = (sentence: string, reply: unknown) => `${sentence} #reply:${JSON.stringify(reply)}`
const bar = (page: Page) => page.getByRole('dialog', { name: 'Command bar' })
// By label: while "Which task?" is listed the input is a combobox, otherwise a textbox.
const field = (page: Page) => page.getByLabel('Tell Claude what to do')
const toasts = (page: Page) => page.locator('.cc-toast-region')

/**
 * Opens `path` and waits for the sidebar's project list: Ctrl+K is a window listener that React adds after its first render, which
 * under load can come after the load event, and a key pressed before it is lost.
 */
async function open(page: Page, path: string) {
  await page.goto(`${run.url}${path}`)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Playground/ }).waitFor()
}

/** Types a sentence and presses Enter once: Claude reads it. */
async function ask(page: Page, sentence: string) {
  await field(page).fill(sentence)
  await field(page).press('Enter')
}

test('T11.02 Ctrl+K anywhere, even in a text field (AC 1)', async ({ page }) => {
  await open(page, '/notebooks/weekly-sync')
  const message = page.getByRole('textbox', { name: 'Message' })
  await message.click()
  await message.pressSequentially('half a sentence')
  await page.keyboard.press('Control+k')
  await expect(bar(page)).toBeVisible()
  await expect(field(page)).toBeFocused()
  // The text in the field behind it is untouched, and the bar shows examples with Juan's own projects.
  await expect(message).toHaveValue('half a sentence')
  await expect(bar(page).getByRole('list', { name: 'Examples' })).toContainText('add a task to')
  for (const url of ['/', '/general', '/due', '/projects/p-playground']) {
    await page.keyboard.press('Escape')
    await open(page, url)
    await page.keyboard.press('Control+k')
    await expect(field(page)).toBeFocused()
  }
})

test('T11.02 an understood command changes nothing before Enter (AC 2)', async ({ page }) => {
  const writes: string[] = []
  page.on('request', (r) => r.method() === 'POST' && r.url().endsWith('/api/commands') && writes.push(r.url()))
  await open(page, '/projects/p-playground')
  const before = (await run.state()).tasks.length
  await page.keyboard.press('Control+k')
  await ask(page, scripted('add a task to Dashboards: hook up calendar, due Friday', { action: 'add_task', title: 'Hook up calendar', projectId: 'p-dashboards', due: '2026-11-13' }))
  await expect(bar(page).getByText('Claude understood')).toBeVisible()
  const list = bar(page).getByRole('definition')
  await expect(list).toHaveText(['Add task', 'Hook up calendar', 'Dashboards', 'Fri, Nov 13'])
  await expect(bar(page).getByText('Enter', { exact: true })).toBeVisible()
  await expect(bar(page)).toContainText('to add task')
  expect((await run.state()).tasks).toHaveLength(before)
  expect(writes).toEqual([])

  await field(page).press('Enter')
  await expect(bar(page)).toHaveCount(0)
  await expect(toasts(page)).toContainText('Task added to Dashboards · Pending')
  await expect(toasts(page).getByRole('button', { name: 'View' })).toBeVisible()
  const state = await run.state()
  expect(state.tasks).toHaveLength(before + 1)
  expect(state.tasks.find((t) => t.title === 'Hook up calendar')).toMatchObject({ projectId: 'p-dashboards', due: '2026-11-13', status: 'pending' })
})

test('T11.02 Escape closes the bar without acting and focus returns to the field (AC 3)', async ({ page }) => {
  await open(page, '/notebooks/weekly-sync')
  const before = (await run.state()).tasks.length
  const message = page.getByRole('textbox', { name: 'Message' })
  await message.click()
  await page.keyboard.press('Control+k')
  await ask(page, scripted('add a task', { action: 'add_task', title: 'Not made' }))
  await expect(bar(page).getByText('Claude understood')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(bar(page)).toHaveCount(0)
  await expect(message).toBeFocused()
  expect((await run.state()).tasks).toHaveLength(before)
})

test('T11.02 sync: goes to the Assistant and the toast offers Open (AC 4)', async ({ page }) => {
  await open(page, '/projects/p-playground')
  const filed = { reply: 'Filed it.', add: [{ client: 'Initech', text: 'Kickoff moved to November.' }], newClients: [] }
  const note = { action: 'note', text: scripted('initech pushed the kickoff to nov', filed) }
  await page.keyboard.press('Control+k')
  await ask(page, scripted('sync: initech pushed the kickoff to nov', note))
  await expect(bar(page).getByText('Send to the Assistant', { exact: true }).first()).toBeVisible()
  await field(page).press('Enter')
  await expect(bar(page)).toHaveCount(0)
  await expect(toasts(page)).toContainText('Sent to Weekly sync notes')
  await toasts(page).getByRole('button', { name: 'Open' }).click()
  await expect(page).toHaveURL(`${run.url}/notebooks/weekly-sync`)
  await expect(page.getByRole('region', { name: 'Initech', exact: true }).getByText('Kickoff moved to November.')).toBeVisible()
})

test('T11.02 Reading… ignores Enter, and after 20 s it is Couldn’t reach Claude with Edit in form (AC 5)', async ({ page }) => {
  const parses: string[] = []
  page.on('request', (r) => r.url().endsWith('/api/command/parse') && parses.push(r.url()))
  await open(page, '/')
  await page.keyboard.press('Control+k')
  await field(page).fill('add a task about the calendar #scenario:slow')
  await field(page).press('Enter')
  await expect(bar(page).getByRole('status')).toHaveText('Reading…')
  await field(page).press('Enter')
  await field(page).press('Enter')
  expect(parses).toHaveLength(1)
  await expect(bar(page).getByRole('alert')).toHaveText(/Couldn't reach Claude\./, { timeout: 35_000 })
  await expect(bar(page).getByRole('alert')).not.toContainText(/stderr|ENOENT|exit/i)
  await expect(bar(page).getByRole('button', { name: 'Edit in form' })).toBeVisible()
})

test('T11.02 Edit in form replaces the bar with Add task, prefilled (AC 6)', async ({ page }) => {
  await open(page, '/projects/p-dashboards')
  await page.keyboard.press('Control+k')
  await ask(page, scripted('what is the weather', { understood: false }))
  await expect(bar(page).getByRole('alert')).toContainText("Couldn't tell what to do. Try “add a task to")
  await bar(page).getByRole('button', { name: 'Edit in form' }).click()
  const add = page.getByRole('dialog', { name: 'Add task' })
  await expect(add).toBeVisible()
  await expect(bar(page)).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(add.getByRole('textbox', { name: 'Title' })).toHaveValue(/^what is the weather #reply:/)
  await expect(add.getByRole('combobox', { name: 'Project' })).toHaveValue('p-dashboards')
  await expect(add.getByRole('textbox', { name: 'Title' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('T11.02 Unarchive uses the marker’s id; a second archived project with the same name stays archived (AC 7)', async ({ page }) => {
  const outside = makeSandbox('T11.02')
  try {
    const folder = path.join(outside, 'Old Site copy')
    mkdirSync(folder, { recursive: true })
    const post = (data: unknown) => page.request.post(`${run.url}/api/commands`, { headers: { Origin: run.url }, data })
    const created = await (await post({ type: 'project.create', payload: { folder, name: 'Old Site' } })).json()
    const twin = created.projects[0] as { id: string; rev: number }
    expect((await post({ type: 'project.archive', payload: { id: twin.id }, expect: { rev: twin.rev } })).ok()).toBe(true)
    const closed = (await run.state()).projects.filter((p) => p.name === 'Old Site')
    expect(closed.map((p) => p.closedAt !== undefined)).toEqual([true, true])

    await open(page, '/')
    await page.keyboard.press('Control+k')
    // The marker names the original, which was archived first: a lookup by name would find the twin instead.
    await ask(page, scripted('add a task to Old Site', { action: 'add_task', title: 'A', projectId: 'p-oldsite' }))
    await expect(bar(page)).toContainText('Old Site is archived.')
    await bar(page).getByRole('button', { name: 'Unarchive' }).click()
    await expect(toasts(page)).toContainText('Unarchived Old Site')
    await expect(bar(page)).toHaveCount(0)
    const projects = (await run.state()).projects
    expect(projects.find((p) => p.id === 'p-oldsite')?.closedAt).toBeUndefined()
    expect(projects.find((p) => p.id === twin.id)?.closedAt).toBeDefined()
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Old Site/ })).toHaveCount(1)
  } finally {
    removeSandbox(outside)
  }
})

test('T11.02 an ambiguous move lists up to 5 tasks, arrows pick, Enter confirms the preview and the move happens only after that', async ({ page }) => {
  await open(page, '/projects/p-playground')
  await page.keyboard.press('Control+k')
  await ask(page, scripted('move the readme thing to done', { action: 'move', taskIds: ['t-review-1', 't-review-2', 't-review-3'], status: 'done' }))
  const options = bar(page).getByRole('listbox', { name: 'Which task?' }).getByRole('option')
  await expect(options).toHaveCount(3)
  await field(page).press('ArrowDown')
  await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true')
  await field(page).press('Enter')
  await expect(bar(page).getByText('Claude understood')).toBeVisible()
  await expect(bar(page).getByRole('definition')).toContainText(['Move to Done', 'Update the contributor guide'])
  const task = (await run.state()).tasks.find((t) => t.id === 't-review-2')!
  expect(task.status).toBe('review')
  await field(page).press('Enter')
  await expect(toasts(page)).toContainText('Moved “Update the contributor guide” to Done')
  expect((await run.state()).tasks.find((t) => t.id === 't-review-2')!.status).toBe('done')
  expect((await run.state()).tasks.find((t) => t.id === 't-review-1')!.status).toBe('review')
})

test('T11.02 open goes to the page, and Ctrl+K with another dialog open does not stack the bar', async ({ page }) => {
  await open(page, '/')
  await page.keyboard.press('Control+k')
  await ask(page, scripted('show my due dates', { action: 'open', target: 'due' }))
  await expect(bar(page).getByRole('button', { name: 'Go to Due dates' })).toBeVisible()
  await field(page).press('Enter')
  await expect(page).toHaveURL(`${run.url}/due`)
  await expect(bar(page)).toHaveCount(0)

  await page.getByRole('button', { name: 'Add task' }).first().click()
  await expect(page.getByRole('dialog', { name: 'Add task' })).toBeVisible()
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(bar(page)).toHaveCount(0)
})
