/**
 * Lines of a Claude Code transcript (`<home>/projects/<folder>/<session id>.jsonl`), as the stub
 * `claude`, the fixture simulator and the sandbox write them. The shapes follow real transcripts;
 * every value is made up (R-Q-3). Plain JavaScript, because the stub runs with `node` and no flags.
 */
import { randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** The folder the fixture transcripts and desktop records name; the sandbox swaps in a real temp folder. */
export const FIXTURE_CWD = 'C:\\fixtures\\playground'
export const NEEDS_INPUT = '[NEEDS INPUT]'
const VERSION = '2.1.0'
const MODEL = 'claude-sonnet-4-5'

/** The folder name Claude Code files a working folder's transcripts under: every non-alphanumeric character becomes `-`. */
export function projectDirName(cwd) {
  return cwd.replace(/[^a-zA-Z0-9]/g, '-')
}

/** Throws unless `dir` is inside the OS temp folder, so nothing ever writes into a real Claude home. */
export function requireTempFolder(dir, name = 'CC_CLAUDE_HOME') {
  if (!dir) throw new Error(`${name} is not set; refusing to write outside the fixture folders`)
  const real = (p) => realpathSync.native(p).toLowerCase()
  if (!existsSync(dir) || !real(dir).startsWith(real(os.tmpdir()) + path.sep)) throw new Error(`${name} must be a folder inside ${os.tmpdir()}, not ${dir}`)
}

/** The transcript file for this session id under a Claude home, or undefined. */
export function findTranscript(home, id) {
  const root = path.join(home, 'projects')
  for (const dir of existsSync(root) ? readdirSync(root) : []) {
    const file = path.join(root, dir, `${id}.jsonl`)
    if (existsSync(file) && statSync(file).isFile()) return file
  }
}

/** The last complete line of a transcript that carries a session, to continue its chain. */
export function lastEntry(file) {
  const lines = readFileSync(file, 'utf8').split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      const entry = JSON.parse(lines[i])
      if (entry.sessionId && entry.uuid) return entry
    } catch {
      // A blank or half-written line.
    }
  }
}

/** Appends lines to a transcript, first ending a half-written last line the way a crash leaves it. */
export function appendLines(file, lines) {
  const text = existsSync(file) ? readFileSync(file, 'utf8') : ''
  const lead = text && !text.endsWith('\n') ? '\n' : ''
  appendFileSync(file, lead + lines.map((l) => JSON.stringify(l) + '\n').join(''))
}

/**
 * Builds the lines of one session, chaining `parentUuid` like Claude Code does. `entrypoint` is
 * `sdk-cli` for `claude -p`, `cli` for a terminal and `claude-desktop` for the desktop app.
 */
export function transcriptWriter({ sessionId, cwd, entrypoint = 'sdk-cli', parentUuid = null, now = () => new Date() }) {
  let parent = parentUuid
  const base = (type) => {
    const uuid = randomUUID()
    const line = { parentUuid: parent, isSidechain: false, userType: 'external', cwd, sessionId, version: VERSION, gitBranch: 'main', entrypoint, type, uuid, timestamp: now().toISOString() }
    parent = uuid
    return line
  }
  const assistant = (content, stopReason) => ({
    ...base('assistant'),
    requestId: `req_${randomUUID().replace(/-/g, '')}`,
    message: { id: `msg_${randomUUID().replace(/-/g, '')}`, type: 'message', role: 'assistant', model: MODEL, content, stop_reason: stopReason, stop_sequence: null, usage: { input_tokens: 1200, output_tokens: 80 } },
  })
  return {
    user: (text) => ({ ...base('user'), message: { role: 'user', content: text } }),
    text: (text) => assistant([{ type: 'text', text }], 'end_turn'),
    toolUse: (name, input) => assistant([{ type: 'tool_use', id: `toolu_${randomUUID().replace(/-/g, '')}`, name, input }], 'tool_use'),
    toolResult: (toolUse, content) => {
      const id = toolUse.message.content[0].id
      return { ...base('user'), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content }] }, toolUseResult: { stdout: content, stderr: '', interrupted: false } }
    },
  }
}

/** What Claude says at the end of a turn, per outcome. */
export const REPLIES = {
  ask: 'I found two ways to do this: keep the current layout and add a toggle, or split the page in two. Which one do you want?',
  'needs-input': `The retry policy is not written down anywhere. Should failed jobs retry three times with backoff, or stop at the first failure?\n\n${NEEDS_INPUT}`,
  finish: 'Done. I updated the checklist, added the two missing steps and ran the tests; they pass.',
}

/** One step of Claude working: a tool call and its result, so the transcript ends mid-turn or carries on. */
export function workLines(w, cwd) {
  const read = w.toolUse('Read', { file_path: path.join(cwd, 'README.md') })
  return [read, w.toolResult(read, '# Playground\n\nA sandbox project.')]
}
