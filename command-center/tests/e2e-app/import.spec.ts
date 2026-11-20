import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { App } from './launch.ts'
import { launchApp } from './launch.ts'
import { removeSandbox, tempFolder } from '../fixtures/sandbox.ts'
import { STORES_DIR } from '../fixtures/stores.ts'

const PROJECTS = ['Playground', 'Dashboards', 'Acme Portal']
const sha = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex')

async function expectHome(app: App, names: string[]) {
  const main = app.page.getByRole('main')
  for (const name of names) await expect(main.getByRole('link', { name: new RegExp(`^${name}`) })).toBeVisible()
}

test('T14.04 first launch with CC_V1_DATA shows the v1 projects; second launch does not re-copy', async () => {
  const root = tempFolder('cc-import-')
  try {
    // First launch: an empty data folder and a v1 folder holding the fixture store `default`.
    const first = await launchApp({ store: 'none', v1: 'default', root })
    let dataDir = ''
    let v1Store = ''
    try {
      dataDir = first.dataDir
      v1Store = path.join(root, 'v1 data', 'cc-store.json')
      const before = sha(v1Store)
      await expectHome(first, PROJECTS)
      await first.page.getByRole('link', { name: /Settings/ }).first().click()
      const machine = first.page.locator('#machine')
      await expect(machine).toContainText(dataDir)
      await expect(machine).toContainText(`Copied from ${path.join(root, 'v1 data')}`)
      await expect(machine).toContainText('That folder was not changed.')
      // The untouched v1 file is kept beside the data, and the v1 folder is as it was.
      const schema = (JSON.parse(readFileSync(v1Store, 'utf8')) as { schemaVersion: number }).schemaVersion
      const backup = path.join(dataDir, 'backups', `cc-store-v${schema}-before-v2-import.json`)
      expect(sha(backup)).toBe(before)
      expect(sha(v1Store)).toBe(before)
    } finally {
      await first.stop()
    }

    // The v1 store changes (it now holds the empty store); the second launch must not copy it.
    copyFileSync(path.join(STORES_DIR, 'empty.json'), v1Store)
    const second = await launchApp({ store: 'none', v1: 'default', root })
    try {
      await expectHome(second, PROJECTS)
      expect(existsSync(path.join(dataDir, 'cc-store.json'))).toBe(true)
      await second.page.getByRole('link', { name: /Settings/ }).first().click()
      await expect(second.page.locator('#machine')).toContainText('Copied from')
    } finally {
      await second.stop()
    }
  } finally {
    removeSandbox(root)
  }
})
