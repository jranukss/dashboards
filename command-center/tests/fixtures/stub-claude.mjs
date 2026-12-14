#!/usr/bin/env node
/**
 * A stand-in for `claude` in tests (ADR-011), run as `node stub-claude.mjs <args>` through
 * `CC_CLAUDE_BIN`. It reads the prompt from the arguments or stdin, and `#scenario:<name>` in the
 * prompt picks what happens:
 *
 * - `finish` (the default): works one step, then ends the turn with a summary.
 * - `ask`: ends the turn with a question.
 * - `needs-input`: ends the turn with a question and the `[NEEDS INPUT]` marker.
 * - `slow`: starts a tool call and keeps running until it is killed (for Stop). With `CC_STUB_CHILD_PID_FILE=<file>` it
 *   also starts a child process, as a real tool call would, and writes the child's pid to that file (a Stop must end it too).
 * - `error`: fails after the prompt, exit code 1; a `--resume` call fails before writing the prompt to the transcript.
 * - `error-midway`: works one step, then fails with an error result, exit code 1 (a run that stopped halfway).
 * - `dup-usage`: ends the turn with one message that the transcript carries three times (same `message.id`
 *   and `usage`), the way the real CLI streams it; the result's usage counts it once.
 *
 * Started in a terminal (stdin is a TTY) with no prompt argument, it shows an interactive screen instead (T17.01): a banner,
 * a `> ` prompt, each line echoed as `echo: <line>` and written to the transcript, `/exit` to end it, `count <n>` to print
 * a number a second (for reconnect tests), `link` to print a line with a web address, two Ctrl+C to end it, and "got Escape" for a
 * lone Escape key. It takes the same `--session-id` and `--resume` flags. With `CC_STUB_INPUT_LOG=<file>` every chunk it reads is
 * appended there as hex, one line per chunk (T17.02: a terminal key must reach it, or not).
 *
 * `--version` prints `CC_STUB_VERSION` (default 2.1.328) like the real CLI does (T15.02).
 * A calendar call (the `calendar` preset: `--allowedTools` names the Google Calendar `list_events` tool, T09.04) never needs
 * `#reply`: `CC_STUB_CALENDAR` picks what happens, `ok` when it is unset. A calendar call whose prompt has `#reply` or `#scenario`,
 * with `CC_STUB_CALENDAR` unset, is answered like any other call (the calendar spike's tests).
 *
 * - `ok`: the transcript has a `list_events` tool call, then the answer `{events}`: three events starting in one, three and five
 *   hours (local offset), or the JSON array in `CC_STUB_CALENDAR_EVENTS`.
 * - `notool`: the same answer with no calendar tool call in the transcript (events `[]` unless `CC_STUB_CALENDAR_EVENTS` is set).
 * - `error`: fails, exit code 1.
 * - `disconnected`: fails saying the Google Calendar connector is not connected, exit code 1.
 *
 * `auth login` and `auth status` stand in for the sign-in (T21.05). `auth login` needs `CLAUDE_CONFIG_DIR` (a folder inside the OS temp
 * folder), prints a fixture link (`CC_STUB_LOGIN_LINK`: `stderr` prints it on stderr, `split` in two chunks, `none` not at all, any
 * `https://` address as is), and then `CC_STUB_LOGIN` picks the end: `ok` signs in at once, `fail` prints an error and exits 1,
 * `hang` runs until it is killed (with `CC_STUB_CHILD_PID_FILE=<file>` it also starts a child and writes its pid there, its own to `<file>.parent`); unset,
 * it waits for one line on stdin, the pasted code, which `CC_STUB_LOGIN_CODE` can make it reject. Signing in writes `.claude.json`
 * with `oauthAccount` (`CC_STUB_EMAIL`, `CC_STUB_ORG`, `CC_STUB_ORG_NAME`) and a made-up token line on stdout. `auth status` answers
 * `{loggedIn}` from that file (exit 1 when signed out); `CC_STUB_AUTH_STATUS=hang` never answers and `none` is a CLI without the command.
 *
 * It writes the transcript for `--session-id <id>` (new) or `--resume <id>` (appended) under
 * `CLAUDE_CONFIG_DIR`, else `CC_CLAUDE_HOME`, which must be inside the OS temp folder, and prints the `--output-format json`
 * result. With `--json-schema`, `#reply:<json>` in the prompt is echoed as `structured_output`.
 * With `CC_STUB_ENV_LOG=<file>`, each call appends `{runAsNode}` (whether `ELECTRON_RUN_AS_NODE` is set) as one JSON line (T17.05).
 * With `CC_CLAUDE_ARGS_LOG=<file>`, each call appends `{args, cwd}` (and `configDir` when `CLAUDE_CONFIG_DIR` is set, T21.03) as one JSON line to that file; a call
 * with `--system-prompt-file <path>` also logs `systemPromptFile` (the path) and `systemPrompt` (the file read
 * as UTF-8). A missing file gives the real CLI's error. `CC_STUB_REJECT_PROMPT_FILE=1` makes the stub reject
 * the flag like a Claude Code that predates it. `CC_STUB_RESUME_DELAY_MS=<n>` makes a `--resume` call wait n ms before it
 * appends the new user line, like a real resumed process that has not written anything yet (default 0).
 */
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { appendLines, findTranscript, lastEntry, projectDirName, REPLIES, requireTempFolder, transcriptWriter, workLines } from './claude-lines.mjs'

/** Flags that take one value, and flags that take every value up to the next flag. */
const VALUE_FLAGS = new Set(['--session-id', '--resume', '-r', '--output-format', '--input-format', '--json-schema', '--permission-mode', '--append-system-prompt', '--system-prompt', '--system-prompt-file', '--model', '--max-turns', '--settings', '--mcp-config', '--fallback-model'])
const CALENDAR_TOOL = 'mcp__claude_ai_Google_Calendar__list_events'
const CALENDAR_SCENARIOS = ['ok', 'notool', 'error', 'disconnected']
const LIST_FLAGS = new Set(['--allowedTools', '--allowed-tools', '--disallowedTools', '--disallowed-tools', '--add-dir'])

function parseArgs(argv) {
  const flags = {}
  const positional = []
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (VALUE_FLAGS.has(arg)) flags[arg] = argv[++i]
    else if (LIST_FLAGS.has(arg)) {
      flags[arg] = []
      while (i + 1 < argv.length && !argv[i + 1].startsWith('-')) flags[arg].push(argv[++i])
    } else if (arg.startsWith('-')) flags[arg] = true
    else positional.push(arg)
  }
  return { flags, prompt: positional.join(' ') }
}

async function readStdin() {
  if (process.stdin.isTTY) return ''
  let text = ''
  for await (const chunk of process.stdin) text += chunk
  return text
}

function fail(message, code = 2) {
  process.stderr.write(`stub-claude: ${message}\n`)
  process.exit(code)
}

if (process.argv[2] === '--version') {
  process.stdout.write(`${process.env.CC_STUB_VERSION ?? '2.1.328'} (Claude Code)
`)
  process.exit(0)
}

if (process.argv[2] === 'auth') await auth(process.argv[3])

const { flags, prompt: argPrompt } = parseArgs(process.argv.slice(2))
const promptFile = flags['--system-prompt-file']
const logged = { args: process.argv.slice(2), cwd: process.cwd(), ...(process.env.CLAUDE_CONFIG_DIR ? { configDir: process.env.CLAUDE_CONFIG_DIR } : {}) }
if (promptFile && process.env.CC_STUB_REJECT_PROMPT_FILE !== '1') {
  try {
    logged.systemPrompt = readFileSync(promptFile, 'utf8')
    logged.systemPromptFile = promptFile
  } catch {
    process.stderr.write(`Error: System prompt file not found: ${promptFile}\n`)
    process.exit(1)
  }
}
if (process.env.CC_STUB_ENV_LOG) appendFileSync(process.env.CC_STUB_ENV_LOG, JSON.stringify({ runAsNode: Object.keys(process.env).some((name) => name.toUpperCase() === 'ELECTRON_RUN_AS_NODE') }) + '\n')
if (process.env.CC_CLAUDE_ARGS_LOG) appendFileSync(process.env.CC_CLAUDE_ARGS_LOG, JSON.stringify(logged) + '\n')
if (promptFile && process.env.CC_STUB_REJECT_PROMPT_FILE === '1') {
  process.stderr.write("error: unknown option '--system-prompt-file'\n")
  process.exit(1)
}
// Like the real CLI, the account's `CLAUDE_CONFIG_DIR` wins; `CC_CLAUDE_HOME` is the app's own spelling of System default (T21.03).
const home = process.env.CLAUDE_CONFIG_DIR || process.env.CC_CLAUDE_HOME
try {
  requireTempFolder(home)
} catch (e) {
  fail(e.message)
}
// Started in a terminal with no prompt and no print flag: the interactive screen (T17.01).
if (process.stdin.isTTY && !argPrompt && !flags['-p'] && !flags['--print']) await interactive()
const prompt = argPrompt || (await readStdin())

const scenario = /#scenario:([a-z-]+)/.exec(prompt)?.[1] ?? 'finish'
if (!['finish', 'ask', 'needs-input', 'slow', 'error', 'error-midway', 'dup-usage'].includes(scenario)) fail(`unknown scenario ${scenario}`)
const format = flags['--output-format'] ?? 'text'
const resumeId = flags['--resume'] ?? flags['-r']
const sessionId = resumeId ?? flags['--session-id'] ?? randomUUID()
const cwd = process.cwd()
const started = Date.now()

let file
let parentUuid = null
if (resumeId) {
  file = findTranscript(home, resumeId)
  if (!file) {
    print({ isError: true, text: `No conversation found with session ID: ${resumeId}` })
    process.exit(1)
  }
  parentUuid = lastEntry(file)?.uuid ?? null
} else {
  if (findTranscript(home, sessionId)) fail(`Session ID ${sessionId} is already in use`, 1)
  const dir = path.join(home, 'projects', projectDirName(cwd))
  mkdirSync(dir, { recursive: true })
  file = path.join(dir, `${sessionId}.jsonl`)
}

const w = transcriptWriter({ sessionId, cwd, entrypoint: 'sdk-cli', parentUuid })
const resumeDelay = resumeId ? Number(process.env.CC_STUB_RESUME_DELAY_MS ?? 0) : 0
if (resumeDelay > 0) await new Promise((resolve) => setTimeout(resolve, resumeDelay))
// A resume that fails, like a session that cannot be resumed, writes nothing: the follower would read a new user line as Claude working.
if (resumeId && scenario === 'error') {
  print({ isError: true, text: 'The stub was asked to fail (#scenario:error).' })
  process.exit(1)
}
appendLines(file, [w.user(prompt)])

// A prompt with #reply or #scenario (the spike's tests) is answered as any other call, unless CC_STUB_CALENDAR is set.
const marked = /#(reply|scenario):/.test(prompt)
const calendar = flags['--allowedTools']?.includes(CALENDAR_TOOL) && (process.env.CC_STUB_CALENDAR || !marked) ? (process.env.CC_STUB_CALENDAR || 'ok') : undefined
if (calendar && !CALENDAR_SCENARIOS.includes(calendar)) fail(`unknown CC_STUB_CALENDAR ${calendar}`)
if (calendar === 'error' || calendar === 'disconnected') {
  print({ isError: true, text: calendar === 'error' ? 'The stub was asked to fail (CC_STUB_CALENDAR=error).' : 'The Google Calendar connector is not connected for this account.' })
  process.exit(1)
}
if (calendar) {
  const events = process.env.CC_STUB_CALENDAR_EVENTS ? JSON.parse(process.env.CC_STUB_CALENDAR_EVENTS) : calendar === 'ok' ? defaultEvents() : []
  const lines = []
  if (calendar === 'ok') {
    const call = w.toolUse(CALENDAR_TOOL, { timeMin: new Date().toISOString() })
    lines.push(call, w.toolResult(call, JSON.stringify(events)))
  }
  // The CLI's own tool for delivering a --json-schema answer, present in every real transcript.
  lines.push(w.toolUse('StructuredOutput', { events }))
  appendLines(file, lines)
  print({ isError: false, text: '', structured: { events } })
  process.exit(0)
}

if (scenario === 'error') {
  print({ isError: true, text: 'The stub was asked to fail (#scenario:error).' })
  process.exit(1)
}
if (scenario === 'error-midway') {
  appendLines(file, workLines(w, cwd))
  print({ isError: true, text: 'The stub failed after working (#scenario:error-midway).' })
  process.exit(1)
}
if (scenario === 'slow') {
  appendLines(file, [w.toolUse('Bash', { command: 'npm run build', description: 'Build the project' })])
  if (process.env.CC_STUB_CHILD_PID_FILE) {
    const tool = spawn(process.execPath, ['-e', 'setInterval(() => {}, 60000)'], { stdio: 'ignore', windowsHide: true })
    writeFileSync(process.env.CC_STUB_CHILD_PID_FILE, String(tool.pid))
  }
  // Runs until killed, like a long tool call.
  setInterval(() => {}, 60_000)
} else {
  const reply = REPLIES[scenario] ?? REPLIES.finish
  if (scenario === 'dup-usage') {
    const message = w.text(reply)
    appendLines(file, [message, message, message])
  } else appendLines(file, [...workLines(w, cwd), w.text(reply)])
  print({ isError: false, text: reply })
}

/**
 * The interactive screen a terminal gets (T17.01): a banner, a `> ` prompt, every line echoed back and written to the
 * transcript as a user line and an assistant line. `/exit` ends it; `count <n>` prints 1 to n, one a second, while the
 * prompt stays usable; two Ctrl+C within two seconds end it, like the real CLI. It never resolves: it ends the process.
 */
function interactive() {
  const sessionFlag = flags['--resume'] ?? flags['-r'] ?? flags['--session-id'] ?? randomUUID()
  let file = findTranscript(home, sessionFlag)
  if ((flags['--resume'] ?? flags['-r']) && !file) fail(`No conversation found with session ID: ${sessionFlag}`, 1)
  if (!file) {
    const dir = path.join(home, 'projects', projectDirName(process.cwd()))
    mkdirSync(dir, { recursive: true })
    file = path.join(dir, `${sessionFlag}.jsonl`)
  }
  const w = transcriptWriter({ sessionId: sessionFlag, cwd: process.cwd(), entrypoint: 'cli', parentUuid: existsSync(file) ? (lastEntry(file)?.uuid ?? null) : null })
  const out = (text) => process.stdout.write(text)
  const prompt = () => out('> ')
  let line = ''
  let lastCtrlC = 0
  let counting
  out(`Stub Claude Code\r\nsession ${sessionFlag}\r\nmode ${flags['--permission-mode'] ?? 'default'}\r\ncwd ${process.cwd()}\r\n`)
  prompt()

  function count(n) {
    let i = 0
    counting = setInterval(() => {
      out(`${++i}\r\n`)
      if (i >= n) {
        clearInterval(counting)
        counting = undefined
        prompt()
      }
    }, 1000)
  }

  function submit(text) {
    if (text === '/exit') process.exit(0)
    if (text === 'link') {
      out('See https://example.com/stub-link for details\r\n')
      return prompt()
    }
    const n = /^count (\d{1,4})$/.exec(text)?.[1]
    if (n) return count(Number(n))
    const reply = `echo: ${text}`
    appendLines(file, [w.user(text), w.text(reply)])
    out(`${reply}\r\n`)
    prompt()
  }

  process.stdin.setRawMode(true)
  process.stdin.setEncoding('utf8')
  process.stdin.on('data', (chunk) => {
    if (process.env.CC_STUB_INPUT_LOG) appendFileSync(process.env.CC_STUB_INPUT_LOG, `${Buffer.from(chunk).toString('hex')}\n`)
    if (chunk === '\x1b') {
      out('got Escape\r\n')
      return prompt()
    }
    for (const ch of chunk) {
      if (ch === '\x03') {
        const now = Date.now()
        if (now - lastCtrlC < 2000) process.exit(0)
        lastCtrlC = now
        out('\r\n(Press Ctrl-C again to exit)\r\n')
        line = ''
        prompt()
      } else if (ch === '\r' || ch === '\n') {
        out('\r\n')
        const text = line.trim()
        line = ''
        lastCtrlC = 0
        if (text) submit(text)
        else prompt()
      } else if (ch === '\x7f' || ch === '\b') {
        line = line.slice(0, -1)
      } else if (ch >= ' ') {
        line += ch
        out(ch)
      }
    }
  })
  process.stdin.on('end', () => process.exit(0))
  return new Promise(() => {})
}

/** Prints the result in the requested output format. */
function print({ isError, text, structured }) {
  if (isError) process.exitCode = 1
  if (format !== 'json') {
    process[isError ? 'stderr' : 'stdout'].write(text + '\n')
    return
  }
  const result = {
    type: 'result',
    subtype: isError ? 'error_during_execution' : 'success',
    is_error: isError,
    duration_ms: Date.now() - started,
    duration_api_ms: Date.now() - started,
    num_turns: isError ? 0 : 2,
    result: text,
    session_id: sessionId,
    total_cost_usd: isError ? 0 : 0.0042,
    usage: { input_tokens: 1200, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 80 },
    permission_denials: [],
    uuid: randomUUID(),
  }
  if (structured) result.structured_output = structured
  else if (flags['--json-schema'] && !isError) {
    const reply = /#reply:(.*)$/m.exec(prompt)?.[1]
    if (!reply) return print({ isError: true, text: 'The stub needs #reply:<json> in the prompt to answer --json-schema.' })
    try {
      result.structured_output = JSON.parse(reply)
    } catch {
      return print({ isError: true, text: `#reply is not JSON: ${reply}` })
    }
  }
  process.stdout.write(JSON.stringify(result) + '\n')
}

/** An ISO 8601 time with the local UTC offset, like the real calendar answer: 2026-11-10T10:00:00-06:00. */
function withOffset(date) {
  const pad = (n) => String(n).padStart(2, '0')
  const minutes = -date.getTimezoneOffset()
  const offset = `${minutes < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(minutes) / 60))}:${pad(Math.abs(minutes) % 60)}`
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${offset}`
}

/** Three meetings of one hour each, starting in one, three and five hours; the first has a Meet link. */
function defaultEvents() {
  const at = (hours) => withOffset(new Date(Math.round((Date.now() + hours * 3_600_000) / 60_000) * 60_000))
  return [
    { title: 'Team standup', start: at(1), end: at(2), joinUrl: 'https://meet.google.com/abc-defg-hij', meta: '' },
    { title: 'Design review', start: at(3), end: at(4), joinUrl: '', meta: 'Room 2' },
    { title: 'Client call', start: at(5), end: at(6), joinUrl: 'https://example.com/join/client', meta: '' },
  ]
}


/** `claude auth login` and `claude auth status`: ends the process. */
async function auth(command) {
  const dir = process.env.CLAUDE_CONFIG_DIR || process.env.CC_CLAUDE_HOME
  try {
    requireTempFolder(dir, 'CLAUDE_CONFIG_DIR')
  } catch (e) {
    fail(e.message)
  }
  const stateFile = path.join(dir, '.claude.json')
  const identity = () => {
    try {
      return JSON.parse(readFileSync(stateFile, 'utf8')).oauthAccount
    } catch {
      return undefined
    }
  }
  if (command === 'status') {
    if (process.env.CC_STUB_AUTH_STATUS === 'none') fail("error: unknown command 'status'", 1)
    if (process.env.CC_STUB_AUTH_STATUS !== 'hang') {
      const who = identity()
      process.stdout.write(JSON.stringify(who?.emailAddress ? { loggedIn: true, authMethod: 'claude.ai', email: who.emailAddress } : { loggedIn: false }) + '\n')
      process.exit(who?.emailAddress ? 0 : 1)
    }
    return await new Promise(() => setInterval(() => {}, 60_000))
  }
  if (command !== 'login') fail(`unknown auth command ${command}`)
  const link = process.env.CC_STUB_LOGIN_LINK ?? 'stdout'
  const url = link.startsWith('https://') ? link : 'https://claude.ai/oauth/authorize?code=true&client_id=fixture-client&state=fixture-state'
  if (link !== 'none') {
    const text = `Opening browser to sign in...\nIf the browser did not open, visit: ${url}\n`
    if (link === 'split') {
      const cut = text.indexOf('state=') + 3
      process.stdout.write(text.slice(0, cut))
      await new Promise((resolve) => setTimeout(resolve, 150))
      process.stdout.write(text.slice(cut))
    } else (link === 'stderr' ? process.stderr : process.stdout).write(text)
  }
  const signIn = () => {
    mkdirSync(dir, { recursive: true })
    writeFileSync(stateFile, JSON.stringify({ numStartups: 1, oauthAccount: { emailAddress: process.env.CC_STUB_EMAIL ?? 'qa.person@example.test', organizationUuid: process.env.CC_STUB_ORG ?? 'org-qa-0001', organizationName: process.env.CC_STUB_ORG_NAME ?? 'QA Org' } }))
    process.stdout.write('Login successful. Token sk-ant-oat01-FIXTURE-TOKEN\n')
    process.exit(0)
  }
  const mode = process.env.CC_STUB_LOGIN
  if (mode === 'ok') {
    await new Promise((resolve) => setTimeout(resolve, 100))
    signIn()
  } else if (mode === 'fail') {
    process.stderr.write('Login failed: fixture error\n')
    process.exit(1)
  } else if (mode === 'hang') {
    if (process.env.CC_STUB_CHILD_PID_FILE) {
      const tool = spawn(process.execPath, ['-e', 'setInterval(() => {}, 60000)'], { stdio: 'ignore', windowsHide: true })
      writeFileSync(process.env.CC_STUB_CHILD_PID_FILE, String(tool.pid))
      writeFileSync(`${process.env.CC_STUB_CHILD_PID_FILE}.parent`, String(process.pid))
    }
    setInterval(() => {}, 60_000)
  } else {
    let input = ''
    for await (const chunk of process.stdin) {
      if (process.env.CC_STUB_INPUT_LOG) appendFileSync(process.env.CC_STUB_INPUT_LOG, `${Buffer.from(chunk).toString('hex')}\n`)
      input += chunk
      if (!input.includes('\n')) continue
      const code = input.split('\n')[0].trim()
      if (process.env.CC_STUB_LOGIN_CODE && code !== process.env.CC_STUB_LOGIN_CODE) {
        process.stderr.write('Invalid code\n')
        process.exit(1)
      }
      signIn()
    }
    process.exit(1)
  }
  await new Promise(() => {})
}
