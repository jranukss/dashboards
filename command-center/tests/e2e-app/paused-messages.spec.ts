import { expect, test } from '@playwright/test'
import { launchApp } from './launch.ts'
import type { App } from './launch.ts'
import { isAlive } from './launchEnv.ts'

// T16.16 AC 15: paused messages live in the background helper (Q-072 A), so closing the window and opening it again keeps them.

test('T16.16 paused rows survive closing the window', async () => {
  const first = await launchApp({ store: 'default' })
  let second: App | undefined
  try {
    const { page } = first
    await expect(page.getByRole('main')).toBeVisible()
    const origin = new URL(page.url()).origin
    const id = await page.evaluate(async () => {
      const res = await fetch('/api/sessions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ owner: { kind: 'project', projectId: 'p-playground' }, title: 'Paused in the app' }) })
      return ((await res.json()) as { sessionId: string }).sessionId
    })
    await page.goto(`${origin}/sessions/${id}`)
    const box = page.getByRole('textbox', { name: 'Message to Claude' })
    for (const text of ['Go slowly #scenario:slow', 'second', 'third']) {
      await box.fill(text)
      await box.press('Enter')
    }
    await expect(page.getByRole('group', { name: 'Queued: third' })).toBeVisible()
    await page.getByRole('button', { name: 'Stop' }).click()
    await expect(page.getByRole('group', { name: 'Paused: second' })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Paused: third' })).toBeVisible()

    await first.quit()
    expect(isAlive(first.helperPid), 'the helper outlives the window').toBe(true)

    second = await launchApp({ store: 'default', root: first.root, pipe: first.pipe })
    expect(second.helperPid, 'the same helper').toBe(first.helperPid)
    await second.page.goto(`http://127.0.0.1:${second.helperPort}/sessions/${id}`)
    await expect(second.page.getByRole('group', { name: 'Paused: second' })).toBeVisible()
    await expect(second.page.getByRole('group', { name: 'Paused: third' })).toBeVisible()
    await expect(second.page.getByRole('button', { name: 'Resume: send 2 paused messages in order' })).toBeEnabled()
    // Nothing was sent by the reopening (negative).
    await expect(second.page.getByRole('log', { name: 'Session messages' }).getByText(/second|third/)).toHaveCount(0)
  } finally {
    await second?.stop()
    await first.stop()
  }
})
