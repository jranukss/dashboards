/**
 * `npm run fixture:sim -- <transcript id> <work|ask|needs-input|finish>`: makes a fixture
 * Claude session move while the app runs on `npm run dev:fixtures`, by appending lines to its
 * transcript in that run's temp Claude home (read from `test-results/fixture-env.json`, or the file
 * `CC_FIXTURE_ENV` names). It refuses any Claude home outside the OS temp folder (R-Q-3).
 *
 * - work: a tool call and its result, then another tool call, so Claude is mid-step.
 * - ask, needs-input, finish: ends the turn with a question, a question and `[NEEDS INPUT]`, or a summary.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { appendLines, findTranscript, lastEntry, REPLIES, requireTempFolder, transcriptWriter, workLines } from './claude-lines.mjs'

const KINDS = ['work', 'ask', 'needs-input', 'finish']

function fail(message) {
  console.error(`fixture:sim: ${message}`)
  process.exit(1)
}

const [id, kind] = process.argv.slice(2)
if (!id || !KINDS.includes(kind)) fail(`usage: npm run fixture:sim -- <transcript id> <${KINDS.join('|')}>`)

const envFile = process.env.CC_FIXTURE_ENV || path.resolve(import.meta.dirname, '../../test-results/fixture-env.json')
if (!existsSync(envFile)) fail(`no ${envFile}; start the app with npm run dev:fixtures -- --port N first`)
const { claudeHome } = JSON.parse(readFileSync(envFile, 'utf8'))
try {
  requireTempFolder(claudeHome)
} catch (e) {
  fail(e.message)
}

const file = findTranscript(claudeHome, id)
if (!file) {
  const ids = readdirSync(path.join(claudeHome, 'projects'), { recursive: true }).filter((f) => String(f).endsWith('.jsonl')).map((f) => path.basename(String(f), '.jsonl'))
  fail(`no transcript ${id} in ${claudeHome}; there are: ${ids.join(', ')}`)
}
const last = lastEntry(file)
if (!last) fail(`${file} has no complete line to continue from`)

const w = transcriptWriter({ sessionId: last.sessionId, cwd: last.cwd, entrypoint: last.entrypoint, parentUuid: last.uuid })
const lines =
  kind === 'work'
    ? [...workLines(w, last.cwd), w.toolUse('Grep', { pattern: 'refresh', path: last.cwd })]
    : [w.text(REPLIES[kind])]
appendLines(file, lines)
console.log(`Appended ${lines.length} line(s) to ${file}`)
