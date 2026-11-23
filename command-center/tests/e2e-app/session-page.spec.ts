import { expect, test } from '@playwright/test'
import { appUnderTest } from './app.ts'

// T16.02. The session page in the app window, on fixture data and the fake SDK (`#scenario:<name>` ends a message).

const app = appUnderTest()

test('T16.02 the session page works in the app window', async () => {
  const { page } = app()
  await expect(page.getByRole('main')).toBeVisible()
  const origin = new URL(page.url()).origin
  // The preload tells the page which platform it runs on: the area keys use Cmd on a Mac.
  expect(await page.evaluate(() => (window as { cc?: { platform?: string } }).cc?.platform)).toBe(process.platform)

  const id = await page.evaluate(async () => {
    const res = await fetch('/api/sessions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ owner: { kind: 'project', projectId: 'p-playground' }, title: 'App window session' }) })
    return ((await res.json()) as { sessionId: string }).sessionId
  })
  await page.goto(`${origin}/sessions/${id}`)
  await expect(page.getByRole('heading', { level: 1, name: 'App window session' })).toBeFocused()

  const box = page.getByRole('textbox', { name: 'Message to Claude' })
  await box.fill('Fix it #scenario:tools')
  await box.press('Enter')
  const log = page.getByRole('log', { name: 'Session messages' })
  await expect(log.getByRole('button', { name: /Steps/ })).toBeVisible()
  await expect(log.getByText('Done. I updated the checklist, added the two missing steps and ran the tests; they pass.')).toBeVisible()

  await box.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+BracketRight`)
  await expect(page.getByRole('radio', { name: 'Chat' })).toBeFocused()
})
