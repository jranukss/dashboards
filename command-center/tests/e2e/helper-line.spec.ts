import { expect, test, type Page } from '@playwright/test'
import { startFixtureServer } from '../fixture-server.ts'
import { realPageAxe } from './axe.ts'
import { readyForAxe } from './ready-for-axe.ts'

// The sidebar's helper line (T20.07): "Background helper: n working" while sessions work or wait, on the `empty` store with the fake SDK.
test.use({ viewport: { width: 1280, height: 900 } })
let run: Awaited<ReturnType<typeof startFixtureServer>>

test.beforeAll(async () => {
  run = await startFixtureServer('empty')
})
test.afterAll(async () => {
  await run?.stop().catch(() => {})
})

const origin = () => ({ origin: run.url })
const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Main' })
const line = (page: Page, n: number) => sidebar(page).getByRole('link', { name: `Background helper: ${n} working` })

async function start(prompt: string) {
  const made = await fetch(`${run.url}/api/sessions`, { method: 'POST', headers: { ...origin(), 'content-type': 'application/json' }, body: JSON.stringify({ owner: { kind: 'general' }, prompt }) })
  expect(made.status).toBe(201)
  return ((await made.json()) as { sessionId: string }).sessionId
}
async function stop(id: string) {
  const closed = await fetch(`${run.url}/api/sessions/${id}/close`, { method: 'POST', headers: { ...origin(), 'content-type': 'application/json' } })
  expect(closed.status).toBe(200)
  await expect.poll(async () => (await run.state()).sessions.find((s) => s.id === id)?.state).toBe('stopped')
}

test('T20.07 sidebar line counts working and waiting, links to Settings, Machine, and goes when none is left', async ({ page }) => {
  await page.goto(`${run.url}/`)
  await expect(sidebar(page).getByRole('link', { name: 'Home' })).toBeVisible()
  await expect(sidebar(page).getByText(/Background helper/)).toHaveCount(0)

  const working = await start('One #scenario:slow')
  await expect(line(page, 1)).toBeVisible()
  const waiting = await start('Two #scenario:permission')
  await expect(line(page, 2)).toBeVisible()

  await line(page, 2).click()
  await expect(page).toHaveURL(/\/settings#machine$/)

  await stop(working)
  await expect(line(page, 1)).toBeVisible()
  await stop(waiting)
  await expect(sidebar(page).getByText(/Background helper/)).toHaveCount(0)
})

test('T20.07 no helper banner or notice shows on the first session (Q-062 A)', async ({ page }) => {
  await page.goto(`${run.url}/`)
  const id = await start('Hello #scenario:slow')
  await expect(line(page, 1)).toBeVisible()
  for (const path of ['/', '/general', '/conversations', '/settings']) {
    await page.goto(`${run.url}${path}`)
    await expect(line(page, 1)).toBeVisible()
    // Settings has its own Machine row about the helper; no other page says anything about it.
    if (path !== '/settings') await expect(page.getByRole('main').getByText(/background helper/i)).toHaveCount(0)
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.getByRole('banner').getByText(/helper/i)).toHaveCount(0)
  }
  await stop(id)
})

for (const [scheme, width] of [['light', 1280], ['dark', 1280], ['light', 360], ['dark', 360]] as const) {
  test(`T20.07 axe on the helper line in ${scheme} at ${width}px`, async ({ page }) => {
    const id = await start('Axe #scenario:slow')
    await page.setViewportSize({ width, height: 800 })
    await readyForAxe(page, scheme, () => page.goto(`${run.url}/`))
    if (width < 800) await page.getByRole('button', { name: /menu/i }).click()
    await expect(line(page, 1)).toBeVisible()
    const results = await realPageAxe(page).analyze()
    expect(results.violations).toEqual([])
    await stop(id)
  })
}
