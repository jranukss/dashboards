import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { realPageAxe } from './axe.ts'
import { readyForAxe } from './ready-for-axe.ts'

// T16.13: rename a session from its header and delete a project or general session with Undo, on the fake SDK (`#scenario:<name>` ends a
// message). Each test has its own server, because each one changes records the others read.

let run: Awaited<ReturnType<typeof startFixtureServer>>
const origin = () => ({ origin: run.url })

test.beforeEach(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
})
test.afterEach(async () => {
  await run.stop()
})

async function newSession(request: APIRequestContext, data: object) {
  const made = await request.post(`${run.url}/api/sessions`, { headers: origin(), data })
  expect(made.status()).toBe(201)
  return ((await made.json()) as { sessionId: string }).sessionId
}
const projectSession = (request: APIRequestContext, title = 'E2E session', prompt?: string) => newSession(request, { owner: { kind: 'project', projectId: 'p-playground' }, title, ...(prompt && { prompt }) })

const field = (page: Page) => page.getByRole('textbox', { name: 'Session title' })
const pen = (page: Page) => page.getByRole('button', { name: 'Edit title' })
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const deleteFromMenu = async (page: Page) => {
  await page.getByRole('button', { name: 'Session options' }).click()
  await page.getByRole('menuitem', { name: /Delete session/ }).click()
}

test('T16.13 rename survives reload (AC 1)', async ({ page, request }) => {
  const id = await projectSession(request, 'Before the rename')
  await page.goto(`${run.url}/sessions/${id}`)
  await expect(heading(page, 'Before the rename')).toBeFocused()
  await pen(page).click()
  await expect(field(page)).toBeFocused()
  await field(page).fill('Explore auth')
  await page.keyboard.press('Tab')
  await expect(heading(page, 'Explore auth')).toBeVisible()
  await page.reload()
  await expect(heading(page, 'Explore auth')).toBeVisible()
  await page.goto(`${run.url}/projects/p-playground/sessions`)
  await expect(page.getByRole('region', { name: 'Claude sessions' }).getByRole('link', { name: /Explore auth/ })).toBeVisible()
  expect((await run.state()).sessions.find((s) => s.id === id)!.title).toBe('Explore auth')
})

test('T16.13 Enter saves and puts focus back on the pen; Escape and an empty title revert (AC 8)', async ({ page, request }) => {
  await page.goto(`${run.url}/sessions/${await projectSession(request, 'Keep me')}`)
  await pen(page).focus()
  await page.keyboard.press('Enter')
  await field(page).fill('Typed then dropped')
  await page.keyboard.press('Escape')
  await expect(heading(page, 'Keep me')).toBeVisible()
  await expect(pen(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await field(page).fill('   ')
  await page.keyboard.press('Tab')
  await expect(heading(page, 'Keep me')).toBeVisible()
  await pen(page).click()
  await field(page).fill('Saved with Enter')
  await page.keyboard.press('Enter')
  await expect(heading(page, 'Saved with Enter')).toBeVisible()
  await expect(pen(page)).toBeFocused()
})

test('T16.13 task rename shows on the card and Due dates (AC 2)', async ({ page, request }) => {
  const id = await newSession(request, { owner: { kind: 'task', taskId: 't-overdue' } })
  await page.goto(`${run.url}/sessions/${id}`)
  await expect(heading(page, 'Renew the staging certificate')).toBeVisible()
  await pen(page).click()
  await field(page).fill('Renew the staging certificate now')
  await page.keyboard.press('Enter')
  await expect(heading(page, 'Renew the staging certificate now')).toBeVisible()
  await page.goto(`${run.url}/projects/p-playground`)
  await expect(page.getByText('Renew the staging certificate now').first()).toBeVisible()
  await page.goto(`${run.url}/due`)
  await expect(page.getByRole('button', { name: /Renew the staging certificate now/ })).toBeVisible()
  expect((await run.state()).tasks.find((t) => t.id === 't-overdue')!.title).toBe('Renew the staging certificate now')
})

test('T16.13 a task session has no Delete session (AC 6, negative)', async ({ page, request }) => {
  await page.goto(`${run.url}/sessions/${await newSession(request, { owner: { kind: 'task', taskId: 't-overdue' } })}`)
  await page.getByRole('button', { name: 'Session options' }).click()
  await expect(page.getByRole('menuitem', { name: /Close/ })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: /Delete session/ })).toHaveCount(0)
})

test('T16.13 delete with Undo (AC 4)', async ({ page, request }) => {
  const id = await projectSession(request, 'Delete me')
  await page.goto(`${run.url}/projects/p-playground/sessions`)
  const list = page.getByRole('region', { name: 'Claude sessions' })
  await expect(list.getByRole('link', { name: /Delete me/ })).toBeVisible()
  await list.getByRole('link', { name: /Delete me/ }).click()
  await deleteFromMenu(page)
  await expect(page).toHaveURL(/\/projects\/p-playground\/sessions$/)
  await expect(page.getByText('Deleted Delete me')).toBeVisible()
  await expect(list.getByRole('link', { name: /Delete me/ })).toHaveCount(0)
  expect((await run.state()).sessions.some((s) => s.id === id)).toBe(false)

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(list.getByRole('link', { name: /Delete me/ })).toBeVisible()
  await list.getByRole('link', { name: /Delete me/ }).click()
  await expect(heading(page, 'Delete me')).toBeVisible()
  expect((await run.state()).sessions.some((s) => s.id === id)).toBe(true)
})

test('T16.13 a general conversation is deleted from its page and Undo brings it back (AC 4)', async ({ page }) => {
  await page.goto(`${run.url}/sessions/s-general-1`)
  await expect(heading(page, 'Plan the week')).toBeVisible()
  await deleteFromMenu(page)
  await expect(page).toHaveURL(/\/conversations$/)
  await expect(page.getByText('Deleted Plan the week')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('link', { name: /Plan the week/ })).toBeVisible()
})

test('T16.13 delete a working session, Undo, Stopped by you (AC 5)', async ({ page, request }) => {
  const id = await projectSession(request, 'Slow one', 'Go slowly #scenario:slow')
  await expect.poll(async () => (await run.state()).sessions.find((s) => s.id === id)?.state).toBe('working')
  await page.goto(`${run.url}/sessions/${id}`)
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
  await deleteFromMenu(page)
  await expect(page.getByText('Deleted Slow one')).toBeVisible()
  await expect(page).toHaveURL(/\/projects\/p-playground\/sessions$/)
  const pending = (await run.state()).pendingDeletes.find((d) => d.recordId === id)
  expect(pending?.sessions?.[0]).toMatchObject({ state: 'stopped', stopped: { by: 'delete' } })

  await page.getByRole('button', { name: 'Undo' }).click()
  await page.goto(`${run.url}/sessions/${id}`)
  await expect(page.getByRole('log', { name: 'Session messages' }).getByText('Stopped by you. Send a message to continue.')).toBeVisible()
  await page.getByRole('textbox', { name: 'Message to Claude' }).fill('Carry on #scenario:reply')
  await page.getByRole('textbox', { name: 'Message to Claude' }).press('Enter')
  await expect.poll(async () => (await run.state()).sessions.find((s) => s.id === id)?.state).toBe('idle')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T16.13 axe is clean while the title is edited, in ${colorScheme}`, async ({ page, request }) => {
    const id = await projectSession(request, 'Axe title')
    await readyForAxe(page, colorScheme, () => page.goto(`${run.url}/sessions/${id}`))
    await pen(page).click()
    await expect(field(page)).toBeFocused()
    expect((await realPageAxe(page).analyze()).violations).toEqual([])
  })
}

test('T16.13 at 360 px the pen, the field and the menu fit', async ({ page, request }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto(`${run.url}/sessions/${await projectSession(request, 'Narrow')}`)
  await pen(page).click()
  await expect(field(page)).toBeVisible()
  await field(page).fill('A much longer session title that has to fit in a narrow window without scrolling sideways')
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Session options' }).click()
  await expect(page.getByRole('menuitem', { name: /Delete session/ })).toBeVisible()
})
