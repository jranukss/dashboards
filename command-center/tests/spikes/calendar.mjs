#!/usr/bin/env node
/**
 * Spike T09.03 (kept for reference, not part of `npm test` or `npm run verify`): runs the calendar call
 * through the shared helper (printJson, preset `calendar`) for one model and prints what it cost.
 *
 *   node tests/spikes/calendar.mjs --model haiku|sonnet|opus [--timeout <seconds>] [--out <folder>] [--extra <text>] [--repeat <1-3>]
 *   node tests/spikes/calendar.mjs --recount <transcript.jsonl>
 *
 * WARNING: with the real `claude` this reads Juan's real Google Calendar through his claude.ai account
 * and costs money (one full call). It asks only for today's remaining events, nothing is written to the
 * calendar (the preset allows only `list_events` and `list_calendars`).
 *
 * Per run it prints: wall time, `total_cost_usd`, tokens, the exact arguments, the number of events and the
 * events as JSON, and, when the call fails, a clear reason (for example the connector not being connected).
 * It saves the session transcript to `<out>/calendar-<model>-<time>.jsonl` (default `test-results/spikes/`)
 * and lists the tools the transcript shows, so you can check that only calendar tools were used.
 *
 * The CLI writes the same assistant message (same `message.id`) two or three times in a transcript, so the
 * transcript totals count each message id once (lines without an id count once each; BUG-061). They are
 * printed next to the CLI's own totals for the call (the cost log keeps input and output tokens, not the
 * cache ones), and `MISMATCH` shows when those differ.
 *
 * `--repeat <n>` (1 to 3, default 1) runs the same call n times back to back, each with its own session id and
 * transcript, and prints per call wall time, cost, cache write and cache read, then the total (T09.07 uses it to
 * see the cache effect). A call that fails is printed and the next one still runs. `--recount <file>` only
 * re-reads a saved transcript with this counting; it calls nothing.
 *
 * `CC_CLAUDE_BIN` points it at a stub (tests/fixtures/stub-claude.mjs); `--extra` adds text to the prompt
 * (the stub needs `#reply:<json>` to answer a schema). The helper's data folder is `<out>/data`, so
 * the cost log and the temporary system prompt file never touch the real `data/`.
 */
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const MODELS = ['haiku', 'sonnet', 'opus']
const CALENDAR_TOOL = 'mcp__claude_ai_Google_Calendar__'
/** The CLI's own tool for delivering a `--json-schema` answer: it reads no data, so it is not counted as a non-calendar tool. */
const ANSWER_TOOL = 'StructuredOutput'
const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..', '..')

const SCHEMA = {
  type: 'object',
  properties: {
    events: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          start: { type: 'string', description: 'ISO 8601 with the UTC offset' },
          end: { type: 'string', description: 'ISO 8601 with the UTC offset' },
          joinUrl: { type: 'string', description: 'The video call link, or an empty string' },
          meta: { type: 'string', description: 'Location or other short detail, or an empty string' },
        },
        required: ['title', 'start', 'end', 'joinUrl', 'meta'],
        additionalProperties: false,
      },
    },
  },
  required: ['events'],
  additionalProperties: false,
}

const SYSTEM_PROMPT = [
  "You read the user's Google Calendar and answer only with the requested JSON.",
  'Use the calendar tools to list events; never change anything.',
  'Include every event on every calendar the user has that still counts for the period asked, once each, ordered by start.',
  'Copy titles exactly. Use an empty string for joinUrl or meta when the event has none.',
].join(' ')

function parseOptions(argv) {
  const options = { timeout: 180, repeat: 1 }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const value = () => {
      if (i + 1 >= argv.length) usage(`${arg} needs a value`)
      return argv[++i]
    }
    if (arg === '--model') options.model = value()
    else if (arg === '--timeout') options.timeout = Number(value())
    else if (arg === '--out') options.out = path.resolve(value())
    else if (arg === '--extra') options.extra = value()
    else if (arg === '--repeat') options.repeat = Number(value())
    else if (arg === '--recount') options.recount = path.resolve(value())
    else usage(`Unknown argument ${arg}`)
  }
  if (options.recount) return options
  if (!MODELS.includes(options.model)) usage(`--model must be one of ${MODELS.join(', ')}`)
  if (!(options.timeout > 0)) usage('--timeout must be a number of seconds')
  if (!Number.isInteger(options.repeat) || options.repeat < 1 || options.repeat > 3) usage('--repeat must be 1, 2 or 3')
  options.out ??= path.join(root, 'test-results', 'spikes')
  return options
}

function usage(message) {
  console.error(`${message}\nUsage: node tests/spikes/calendar.mjs --model haiku|sonnet|opus [--timeout <seconds>] [--out <folder>] [--extra <text>] [--repeat <1-3>]
       node tests/spikes/calendar.mjs --recount <transcript.jsonl>`)
  process.exit(2)
}

/** The prompt: today's date and time in Juan's local time zone, and only the events still to come. */
function buildPrompt(now, extra) {
  const pad = (n) => String(n).padStart(2, '0')
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(now)
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const offsetMin = -now.getTimezoneOffset()
  const sign = offsetMin < 0 ? '-' : '+'
  const offset = `${sign}${pad(Math.floor(Math.abs(offsetMin) / 60))}:${pad(Math.abs(offsetMin) % 60)}`
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`
  const lines = [
    `Today is ${weekday} ${date}. The time now is ${time} in the time zone ${zone} (UTC${offset}).`,
    `List only today's REMAINING events: those on ${date} that have not ended yet (end after ${time}). Skip events that already ended and events on other days.`,
    `Give start and end as ISO 8601 with the offset ${offset}.`,
  ]
  if (extra) lines.push(extra)
  return lines.join('\n')
}

/** The transcript of session `id` under the Claude home, or undefined. */
function findTranscript(home, id) {
  const projects = path.join(home, 'projects')
  for (const dir of existsSync(projects) ? readdirSync(projects) : []) {
    const file = path.join(projects, dir, `${id}.jsonl`)
    if (existsSync(file)) return file
  }
}

/**
 * The tools called and the token usage the transcript shows (cache tokens included, which the cost log does not keep).
 * An assistant message the CLI wrote several times counts once (its last line wins); a line without an id counts on its own.
 */
function readTranscript(file) {
  const tools = {}
  const byId = new Map()
  const withoutId = []
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    let entry
    try {
      entry = JSON.parse(line)
    } catch {
      continue
    }
    if (entry?.type !== 'assistant' || !entry.message) continue
    const id = typeof entry.message.id === 'string' && entry.message.id ? entry.message.id : undefined
    if (!id || !byId.has(id)) {
      for (const part of Array.isArray(entry.message.content) ? entry.message.content : []) {
        if (part?.type === 'tool_use') tools[part.name] = (tools[part.name] ?? 0) + 1
      }
    }
    const u = entry.message.usage
    if (!u) continue
    if (id) byId.set(id, u)
    else withoutId.push(u)
  }
  const usage = { input: 0, cacheCreation: 0, cacheRead: 0, output: 0 }
  for (const u of [...byId.values(), ...withoutId]) {
    usage.input += u.input_tokens ?? 0
    usage.cacheCreation += u.cache_creation_input_tokens ?? 0
    usage.cacheRead += u.cache_read_input_tokens ?? 0
    usage.output += u.output_tokens ?? 0
  }
  return { tools, usage }
}

/** The last entry the helper wrote to the cost log of this run. */
function lastCostEntry(dataDir) {
  const file = path.join(dataDir, 'logs', 'claude-calls.jsonl')
  if (!existsSync(file)) return undefined
  const lines = readFileSync(file, 'utf8').trim().split('\n')
  return JSON.parse(lines[lines.length - 1])
}

const describeUsage = ({ input, cacheCreation, cacheRead, output }) => `input ${input}, cache write ${cacheCreation}, cache read ${cacheRead}, output ${output}`

/** Prints the transcript totals and tools of a saved transcript; no call is made. */
function recount(file) {
  if (!existsSync(file)) {
    console.error(`No such transcript: ${file}`)
    process.exit(1)
  }
  const { tools, usage } = readTranscript(file)
  console.log(`tokens (transcript, each message id once): ${describeUsage(usage)}`)
  console.log(`tools used: ${Object.keys(tools).length ? Object.entries(tools).map(([n, c]) => `${n} x${c}`).join(', ') : 'none'}`)
}

/** Runs one call and prints what it cost; resolves with the figures the repeat total needs, `ok` false when the call failed. */
async function runCall({ options, bin, dataDir, cwd, home, helper, label }) {
  const { printJson, buildArgs, CliError } = helper
  const now = new Date()
  const sessionId = randomUUID()
  const prompt = buildPrompt(now, options.extra)
  const call = { preset: 'calendar', args: ['--session-id', sessionId], cwd, prompt, schema: SCHEMA, model: options.model, systemPrompt: SYSTEM_PROMPT, timeoutMs: options.timeout * 1000, kind: 'calendar-spike' }
  const shownArgs = buildArgs({ ...call, systemPromptFile: '<temporary system prompt file>' })

  console.log(`== calendar spike: model ${options.model}${label} ==`)
  console.log(`claude: ${bin.path}`)
  console.log(`session: ${sessionId}`)
  console.log(`arguments: ${JSON.stringify(shownArgs)}`)
  console.log(`system prompt: ${SYSTEM_PROMPT}`)
  console.log(`prompt (stdin):
${prompt}
`)

  const started = Date.now()
  let answer
  let failure
  try {
    answer = await printJson(call, { bin: bin.path, dataDir })
  } catch (error) {
    failure = error instanceof CliError ? `${error.kind}: ${error.message}` : error instanceof Error ? error.message : String(error)
  }
  const seconds = (Date.now() - started) / 1000

  const transcript = findTranscript(home, sessionId)
  let saved
  let seen
  if (transcript) {
    saved = path.join(options.out, `calendar-${options.model}-${now.toISOString().replace(/[:.]/g, '-')}-${sessionId.slice(0, 8)}.jsonl`)
    copyFileSync(transcript, saved)
    seen = readTranscript(transcript)
  }
  const cost = lastCostEntry(dataDir)
  const totalCost = answer?.totalCostUsd ?? cost?.total_cost_usd ?? 0

  console.log(`wall time: ${seconds.toFixed(1)} s`)
  console.log(`total_cost_usd: ${totalCost.toFixed(4)}`)
  console.log(`tokens (CLI result, via the cost log): input ${cost?.input_tokens ?? 0}, output ${cost?.output_tokens ?? 0}`)
  if (seen) {
    console.log(`tokens (transcript, each message id once): ${describeUsage(seen.usage)}`)
    if (cost && (seen.usage.input !== cost.input_tokens || seen.usage.output !== cost.output_tokens)) {
      console.log(`MISMATCH: the transcript has input ${seen.usage.input}, output ${seen.usage.output}; the CLI result has input ${cost.input_tokens}, output ${cost.output_tokens}`)
    }
  }
  const toolNames = Object.keys(seen?.tools ?? {})
  const other = toolNames.filter((name) => !name.startsWith(CALENDAR_TOOL) && name !== ANSWER_TOOL)
  console.log(`tools used: ${toolNames.length ? toolNames.map((n) => `${n} x${seen.tools[n]}`).join(', ') : 'none'}`)
  console.log(other.length ? `NOT ONLY CALENDAR TOOLS: ${other.join(', ')}` : toolNames.length ? 'only calendar tools were used' : 'no tool was called')
  console.log(saved ? `transcript saved: ${saved}` : `transcript not found under ${home} (session ${sessionId})`)

  const figures = { seconds, cost: totalCost, cacheWrite: seen?.usage.cacheCreation ?? 0, cacheRead: seen?.usage.cacheRead ?? 0 }
  if (failure) {
    console.log(`FAILED: ${failure}`)
    if (/connect|authenticat|authori[sz]|log ?in|not available|permission/i.test(failure)) console.log('Hint: the Google Calendar connector may not be connected for this claude.ai account.')
    return { ...figures, ok: false }
  }
  const events = answer.structuredOutput?.events
  if (!Array.isArray(events)) {
    console.log(`FAILED: the answer is not {events: [...]}. Text: ${answer.text.slice(0, 300)}`)
    return { ...figures, ok: false }
  }
  console.log(`events: ${events.length}`)
  console.log(JSON.stringify(events, null, 2))
  if (seen && !toolNames.some((name) => name.startsWith(CALENDAR_TOOL))) {
    console.log('WARNING: no calendar tool was called, so these events did not come from the calendar (connector not connected?).')
  }
  console.log(`events without a join link: ${events.filter((e) => !e.joinUrl).length}`)
  return { ...figures, ok: true }
}

async function main() {
  const options = parseOptions(process.argv.slice(2))
  if (options.recount) return recount(options.recount)
  const helper = await import('../../server/claude/cli.ts')
  const { claudeBin } = await import('../../server/host/locate.ts')
  const { claudeHome } = await import('../../server/host/paths.ts')

  const bin = claudeBin()
  if (!bin.found) {
    console.error(`Claude CLI not found${bin.setBy ? ` (${bin.setBy} points at ${bin.path})` : ''}. Install it or set CC_CLAUDE_BIN.`)
    process.exit(1)
  }
  const dataDir = path.join(options.out, 'data')
  const cwd = path.join(options.out, 'cwd')
  mkdirSync(dataDir, { recursive: true })
  mkdirSync(cwd, { recursive: true })
  const home = claudeHome().path

  const results = []
  for (let i = 1; i <= options.repeat; i++) {
    const label = options.repeat > 1 ? `, call ${i} of ${options.repeat}` : ''
    results.push(await runCall({ options, bin, dataDir, cwd, home, helper, label }))
  }
  if (results.some((r) => !r.ok)) process.exitCode = 1
  if (options.repeat === 1) return

  console.log(`
== ${options.repeat} calls, ${options.model} ==`)
  results.forEach((r, i) => console.log(`call ${i + 1}: ${r.ok ? 'ok' : 'FAILED'}, wall time ${r.seconds.toFixed(1)} s, total_cost_usd ${r.cost.toFixed(4)}, cache write ${r.cacheWrite}, cache read ${r.cacheRead}`))
  const sum = (key) => results.reduce((total, r) => total + r[key], 0)
  console.log(`total: wall time ${sum('seconds').toFixed(1)} s, total_cost_usd ${sum('cost').toFixed(4)}, cache write ${sum('cacheWrite')}, cache read ${sum('cacheRead')}`)
}

try {
  await main()
} catch (error) {
  // Plain Node before 22.18 cannot import the helper's .ts files without the flag.
  if (error?.code === 'ERR_UNKNOWN_FILE_EXTENSION' && !process.execArgv.includes('--experimental-strip-types')) {
    const run = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings=ExperimentalWarning', fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit' })
    process.exit(run.status ?? 1)
  }
  console.error(`The spike script failed: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}
