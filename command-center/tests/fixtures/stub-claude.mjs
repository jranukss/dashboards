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
 * - `error`: fails after the prompt, exit code 1.
 * - `error-midway`: works one step, then fails with an error result, exit code 1 (a run that stopped halfway).
 * - `dup-usage`: ends the turn with one message that the transcript carries three times (same `message.id`
 *   and `usage`), the way the real CLI streams it; the result's usage counts it once.
 *
 * It writes the transcript for `--session-id <id>` (new) or `--resume <id>` (appended) under
 * `CC_CLAUDE_HOME`, which must be inside the OS temp folder, and prints the `--output-format json`
 * result. With `--json-schema`, `#reply:<json>` in the prompt is echoed as `structured_output`.
 * With `CC_CLAUDE_ARGS_LOG=<file>`, each call appends `{args, cwd}` as one JSON line to that file; a call
 * with `--system-prompt-file <path>` also logs `systemPromptFile` (the path) and `systemPrompt` (the file read
 * as UTF-8). A missing file gives the real CLI's error. `CC_STUB_REJECT_PROMPT_FILE=1` makes the stub reject
 * the flag like a Claude Code that predates it.
 */
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { appendLines, findTranscript, lastEntry, projectDirName, REPLIES, requireTempFolder, transcriptWriter, workLines } from './claude-lines.mjs'

/** Flags that take one value, and flags that take every value up to the next flag. */
const VALUE_FLAGS = new Set(['--session-id', '--resume', '-r', '--output-format', '--input-format', '--json-schema', '--permission-mode', '--append-system-prompt', '--system-prompt', '--system-prompt-file', '--model', '--max-turns', '--settings', '--mcp-config', '--fallback-model'])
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

const { flags, prompt: argPrompt } = parseArgs(process.argv.slice(2))
const promptFile = flags['--system-prompt-file']
const logged = { args: process.argv.slice(2), cwd: process.cwd() }
if (promptFile && process.env.CC_STUB_REJECT_PROMPT_FILE !== '1') {
  try {
    logged.systemPrompt = readFileSync(promptFile, 'utf8')
    logged.systemPromptFile = promptFile
  } catch {
    process.stderr.write(`Error: System prompt file not found: ${promptFile}\n`)
    process.exit(1)
  }
}
if (process.env.CC_CLAUDE_ARGS_LOG) appendFileSync(process.env.CC_CLAUDE_ARGS_LOG, JSON.stringify(logged) + '\n')
if (promptFile && process.env.CC_STUB_REJECT_PROMPT_FILE === '1') {
  process.stderr.write("error: unknown option '--system-prompt-file'\n")
  process.exit(1)
}
const prompt = argPrompt || (await readStdin())
const home = process.env.CC_CLAUDE_HOME
try {
  requireTempFolder(home)
} catch (e) {
  fail(e.message)
}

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
appendLines(file, [w.user(prompt)])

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

/** Prints the result in the requested output format. */
function print({ isError, text }) {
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
  if (flags['--json-schema'] && !isError) {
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
