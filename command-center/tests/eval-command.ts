/**
 * npm run eval:command: sends the sentences in fixtures/command-evals.json through the real `claude`
 * and the real parser, against the default fixture store, and prints the pass rate. It uses Juan's
 * login, costs a few cents and is not part of `npm run verify`. Everything it writes goes to a temp folder.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { claudeBin } from '../server/host/locate.ts'
import { parseCommand } from '../server/command/parse.ts'
import type { ParseResult } from '../server/command/schema.ts'
import { loadFixtureStore } from './fixtures/stores.ts'

interface Case {
  text: string
  expect: Record<string, string>
}

const file = JSON.parse(readFileSync(path.join(import.meta.dirname, 'fixtures', 'command-evals.json'), 'utf8')) as { today: string; cases: Case[] }
const [y, m, d] = file.today.split('-').map(Number)
const now = new Date(y!, m! - 1, d!, 10, 0)

const root = mkdtempSync(path.join(os.tmpdir(), 'cc-eval-command-'))
const dataDir = path.join(root, 'data')
const cwd = path.join(root, 'cwd')
mkdirSync(dataDir)
mkdirSync(cwd)

/** The first way `result` differs from what the case expects, or undefined. */
function mismatch(result: ParseResult, expected: Record<string, string>): string | undefined {
  const proposal = result.result === 'proposal' ? result.proposal : undefined
  const actual: Record<string, string | undefined> = {
    result: result.result,
    action: proposal?.action,
    title: proposal?.title,
    projectId: proposal?.projectId,
    due: proposal?.due,
    status: proposal?.status,
    target: proposal?.target,
    taskId: proposal?.taskIds?.[0],
  }
  for (const [key, want] of Object.entries(expected)) {
    const got = actual[key]
    const ok = key === 'title' ? got?.toLowerCase().includes(want.toLowerCase()) : got === want
    if (!ok) return `${key}: wanted ${want}, got ${got ?? 'nothing'}`
  }
}

try {
  const store = loadFixtureStore('default', path.join(root, 'sandbox'), now)
  const claude = { bin: claudeBin().path, dataDir }
  let passed = 0
  for (const c of file.cases) {
    const result = await parseCommand({ text: c.text }, { store, claude, cwd, now })
    const problem = mismatch(result, c.expect)
    if (!problem) passed++
    console.log(`${problem ? 'FAIL' : 'ok  '} ${c.text}${problem ? `\n       ${problem}` : ''}`)
  }
  console.log(`\n${passed}/${file.cases.length} passed (${Math.round((passed / file.cases.length) * 100)}%)`)
  process.exitCode = passed === file.cases.length ? 0 : 1
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
}
