import { realpathSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { MachineReport } from '../../shared/machine.ts'
import { STUB_CLAUDE } from '../fixtures/sandbox.ts'

const temp = realpathSync.native(os.tmpdir()).toLowerCase() + path.sep

test('T01.07 the server under test uses fixture folders in the temp folder', async ({ request }) => {
  const report = (await (await request.get('/api/machine')).json()) as MachineReport
  const row = (id: string) => report.rows.find((r) => r.id === id)!
  for (const [id, setBy] of [
    ['claude-home', 'CC_CLAUDE_HOME'],
    ['claude-desktop', 'CC_CLAUDE_DESKTOP'],
    ['data', 'CC_DATA'],
  ]) {
    expect(row(id), id).toMatchObject({ setBy, state: 'found' })
    expect(row(id).path.toLowerCase().startsWith(temp), `${id} at ${row(id).path}`).toBe(true)
  }
  expect(row('claude-cli')).toMatchObject({ setBy: 'CC_CLAUDE_BIN', state: 'found', path: STUB_CLAUDE })
})
