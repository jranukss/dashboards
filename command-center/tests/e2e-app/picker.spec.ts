import { mkdtempSync, realpathSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { removeSandbox } from '../fixtures/sandbox.ts'
import { launchApp } from './launch.ts'
import type { App } from './launch.ts'

// T14.05. The native dialog cannot be driven, so `CC_FOLDER_PICK_RESULT` stands in for it inside main (electron/ipc/pickFolder.ts).

let app: App | undefined
let picked: string | undefined
test.afterEach(async () => {
  await app?.stop()
  app = undefined
  if (picked) removeSandbox(picked)
  picked = undefined
})

async function openNewProject(stub: string) {
  app = await launchApp({ store: 'default', env: { CC_FOLDER_PICK_RESULT: stub } })
  await app.page.getByRole('button', { name: 'New project' }).click()
  const dialog = app.page.getByRole('dialog', { name: 'New project' })
  return { dialog, folder: dialog.getByRole('textbox', { name: 'Folder' }), browse: dialog.getByRole('button', { name: 'Browse' }) }
}

test('T14.05 Browse fills the folder with the long path of the picked folder (AC 1)', async () => {
  // Not resolved on purpose: Windows may hand out the temp folder by its 8.3 short name, and the check gives the long one (R-RUN-6).
  picked = mkdtempSync(path.join(os.tmpdir(), 'cc-picked-'))
  const { folder, browse } = await openNewProject(picked)
  await browse.click()
  await expect(folder).toHaveValue(realpathSync.native(picked))
})

test('T14.05 a cancelled Browse keeps what was typed (AC 2)', async () => {
  const { folder, browse } = await openNewProject('cancel')
  await folder.fill('C:\\typed by hand')
  await browse.click()
  await expect(browse).toBeFocused()
  await expect(folder).toHaveValue('C:\\typed by hand')
})

// Checked in the app: the page's own window.focus() leaves a minimised window minimised, so the preload has focusWindow().
test('T14.05 window.cc.focusWindow() restores a minimised window, for a notification click (AC 4)', async () => {
  app = await launchApp({ store: 'default' })
  const { electron, page } = app
  const minimised = () => electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isMinimized())
  await electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.minimize())
  await expect.poll(minimised).toBe(true)
  await page.evaluate(() => (window as unknown as { cc: { focusWindow(): Promise<void> } }).cc.focusWindow())
  await expect.poll(minimised).toBe(false)
})
