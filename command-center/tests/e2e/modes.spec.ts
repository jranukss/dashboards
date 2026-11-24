import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import type { ClaudeSession, Store } from '../../shared/model.ts'
import { startFixtureServer } from '../fixture-server.ts'
import { realPageAxe } from './axe.ts'
import { readyForAxe } from './ready-for-axe.ts'

// T16.06: the mode and model pills on the session page, on the fake SDK. Every test makes its own session.

let run: Awaited<ReturnType<typeof startFixtureServer>>
let url = ''
const origin = () => ({ origin: url })

test.beforeAll(async () => {
  test.setTimeout(120_000)
  run = await startFixtureServer('default')
  url = run.url
})
test.afterAll(async () => {
  await run.stop()
})

async function newSession(request: APIRequestContext, owner: { kind: string; projectId?: string } = { kind: 'project', projectId: 'p-playground' }) {
  const made = await request.post(`${url}/api/sessions`, { headers: origin(), data: { owner, title: 'Modes', ...(owner.kind === 'general' ? {} : { permissionMode: 'default' }) } })
  expect(made.status()).toBe(201)
  return ((await made.json()) as { sessionId: string }).sessionId
}
const recordOf = async (request: APIRequestContext, id: string) => {
  const state = await request.get(`${url}/api/state`, { headers: origin() })
  return ((await state.json()).store as Store).sessions.find((s: ClaudeSession) => s.id === id)!
}

const box = (page: Page) => page.getByRole('textbox', { name: 'Message to Claude' })
async function say(page: Page, text: string) {
  await box(page).fill(text)
  await box(page).press('Enter')
}
/** The session has a process: its models are listed (and `setModel` reaches it). */
const hasProcess = (request: APIRequestContext, id: string) =>
  expect.poll(async () => ((await (await request.get(`${url}/api/sessions/${id}/models`, { headers: origin() })).json()) as { models: unknown[] }).models.length).toBeGreaterThan(0)
const pick = async (page: Page, pill: string, option: RegExp) => {
  await page.getByRole('button', { name: pill }).click()
  await page.getByRole('menuitemradio', { name: option }).click()
}

test('T16.06 Plan applies live: the pill reads Plan, the record saves it and the turn keeps running', async ({ page, request }) => {
  const id = await newSession(request)
  await page.goto(`${url}/sessions/${id}`)
  await say(page, 'Go slowly #scenario:slow')
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()

  await pick(page, 'Ask, permission mode', /^Plan/)
  await expect(page.getByRole('button', { name: 'Plan, permission mode' })).toBeVisible()
  await expect.poll(async () => (await recordOf(request, id)).permissionMode).toBe('plan')
  // Not interrupted: Claude still works, and Stop is still the way out.
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
  await expect(page.getByRole('log', { name: 'Session messages' }).getByText('Claude is working')).toBeVisible()
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByRole('button', { name: 'Plan, permission mode' })).toBeVisible()
})

test('T16.06 the mode menu lists exactly Ask, Accept edits, Auto, Plan (negative: no skip-permissions choice)', async ({ page, request }) => {
  await page.goto(`${url}/sessions/${await newSession(request)}`)
  await page.getByRole('button', { name: 'Ask, permission mode' }).click()
  const items = page.getByRole('menuitemradio')
  await expect(items).toHaveCount(4)
  await expect(items.locator('.cc-menu__label')).toHaveText(['Ask', 'Accept edits', 'Auto', 'Plan'])
  await expect(page.getByRole('menu').getByText(/skip|bypass|dangerous/i)).toHaveCount(0)
  await page.keyboard.press('Escape')
})

test('T16.06 a model picked on a closed session is saved for the next open, and an open session lists its own models', async ({ page, request }) => {
  const id = await newSession(request)
  await page.goto(`${url}/sessions/${id}`)
  await pick(page, "Claude Code's default, model", /^Sonnet/)
  await expect(page.getByRole('button', { name: 'Sonnet, model' })).toBeVisible()
  await expect.poll(async () => (await recordOf(request, id)).model).toBe('sonnet')

  // The next open (the first message) runs with it; the pill keeps it and the menu now comes from the open process.
  await say(page, 'Hello #scenario:reply')
  await hasProcess(request, id)
  await page.getByRole('button', { name: 'Sonnet, model' }).click()
  await expect(page.getByRole('menuitemradio').locator('.cc-menu__label')).toHaveText(["Claude Code's default", 'Opus', 'Sonnet', 'Haiku'])
  await page.getByRole('menuitemradio', { name: /^Claude Code's default/ }).click()
  await expect(page.getByRole('button', { name: "Claude Code's default, model" })).toBeVisible()
  await expect.poll(async () => (await recordOf(request, id)).model).toBeUndefined()
})

test('T16.06 a model the CLI rejects is refused with its reason and the record keeps the old one', async ({ page, request }) => {
  const id = await newSession(request)
  await page.goto(`${url}/sessions/${id}`)
  await say(page, 'Hello #scenario:reply')
  await hasProcess(request, id)
  const refused = await request.patch(`${url}/api/sessions/${id}`, { headers: origin(), data: { model: 'bad-model' } })
  expect(refused.status()).toBe(422)
  expect(await refused.json()).toMatchObject({ error: "Claude didn't take that change.", reason: expect.stringContaining('bad-model') })
  expect((await recordOf(request, id)).model).toBeUndefined()
  await expect(page.getByRole('button', { name: "Claude Code's default, model" })).toBeVisible()
})

test('T16.06 a mode change keeps the pending request: Claude still waits for the answer', async ({ page, request }) => {
  const id = await newSession(request)
  await page.goto(`${url}/sessions/${id}`)
  await say(page, 'Run the tests #scenario:permission')
  await expect(page.getByRole('log', { name: 'Session messages' }).getByText('Waiting for you')).toBeVisible()
  const pending = async () => ((await (await request.get(`${url}/api/sessions/${id}/live`, { headers: origin() })).json()) as { prompts: unknown[] }).prompts.length
  expect(await pending()).toBe(1)

  await pick(page, 'Ask, permission mode', /^Auto/)
  await expect(page.getByRole('button', { name: 'Auto, permission mode' })).toBeVisible()
  await expect.poll(async () => (await recordOf(request, id)).permissionMode).toBe('auto')
  expect(await pending()).toBe(1)
  expect((await recordOf(request, id)).state).toBe('waiting')
  await expect(page.getByRole('log', { name: 'Session messages' }).getByText('Waiting for you')).toBeVisible()
})

test('T16.06 a general conversation shows the Read-only tag and no mode pill (negative)', async ({ page, request }) => {
  await page.goto(`${url}/sessions/${await newSession(request, { kind: 'general' })}`)
  await expect(page.getByText('Read-only')).toBeVisible()
  await expect(page.getByRole('button', { name: /permission mode/ })).toHaveCount(0)
})

test('T16.06 the pills work from the keyboard and are named by their value', async ({ page, request }) => {
  await page.goto(`${url}/sessions/${await newSession(request)}`)
  const mode = page.getByRole('button', { name: 'Ask, permission mode' })
  await mode.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitemradio', { name: /^Ask/ })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitemradio', { name: /^Accept edits/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Accept edits, permission mode' })).toBeFocused()
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`T16.06 axe is clean with the mode menu and the model menu open in ${colorScheme}`, async ({ page, request }) => {
    const id = await newSession(request)
    await readyForAxe(page, colorScheme, () => page.goto(`${url}/sessions/${id}`))
    await expect(box(page)).toBeVisible()
    await page.getByRole('button', { name: 'Ask, permission mode' }).click()
    await expect(page.getByRole('menu')).toBeVisible()
    expect((await realPageAxe(page).analyze()).violations).toEqual([])
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: "Claude Code's default, model" }).click()
    await expect(page.getByRole('menu')).toBeVisible()
    expect((await realPageAxe(page).analyze()).violations).toEqual([])
  })
}

test('T16.06 at 360 px the pills fit and the menu stays inside the window', async ({ page, request }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto(`${url}/sessions/${await newSession(request)}`)
  await page.getByRole('button', { name: 'Ask, permission mode' }).click()
  const menu = await page.getByRole('menu').boundingBox()
  expect(menu!.x).toBeGreaterThanOrEqual(0)
  expect(menu!.x + menu!.width).toBeLessThanOrEqual(360)
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false)
})
