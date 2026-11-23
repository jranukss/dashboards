/**
 * Command Center's local API as one framework-free request handler (ADR-001). Two entries mount it:
 * server/vite-plugin.ts for `npm run dev`, and server/main.ts for `npm start`. Every request goes through
 * the route table in server/http/router.ts, which runs the localhost guard first (R-RUN-2). POC routes:
 *
 * - GET  /api/health        liveness check
 * - GET  /api/state         the v1 store, `{store, rev}` (server/store/, T02.02)
 * - POST /api/chat          one turn of a general task's conversation (`claude -p`, read-only tools)
 * - POST /api/run           start Claude on a task in the project folder (background, desktop app or terminal)
 * - POST /api/reply         answer a background session (`claude -p --resume`)
 * - POST /api/open          show a session in the Claude desktop app, or a project's folder (`target: 'folder'`, T05.06); a task's session is opened by `target: 'conversation' | 'copy' | 'terminal'` with `taskId` (T07.06)
 * - GET  /api/claude-projects  folders Claude Code has worked in (transcripts + desktop records)
 *
 * v1 routes:
 *
 * - GET  /api/machine        the machine report (R-OS-5, R-OS-6)
 * - GET  /api/host           the helper: version, pid, start time, log path and the sessions working or waiting (T20.02)
 * - POST /api/machine/check  check again (Settings → Machine)
 * - POST /api/hooks/install, /api/hooks/remove  Settings → Install hooks and Remove hooks, `{record}` (server/routes/hooks.ts, T12.05)
 * - POST /api/hooks          one Claude Code hook event from the hook script, token instead of Origin (server/claude/hooks/endpoint.ts, T12.04)
 * - POST /api/commands       one typed command on the store, `{type, payload, expect}` (ADR-003, T02.04)
 * - POST /api/command/parse  command bar text → one proposed action, `{text, currentProjectId?}` (server/command/, T11.01)
 * - GET  /api/events         server-sent events: changes, reload, live, event, replied, heartbeat (server/http/sse.ts, T02.06)
 * - GET  /api/folders/suggestions  folders Claude worked in that are not projects (server/routes/folders.ts, T05.01)
 * - POST /api/folders/check  one folder: usable (with `claudeMd`), used by a project, or never a project
 * - POST /api/folders/pick   Browse: `{path}`, `{cancelled: true}`, or an error; the native Windows dialog, 409 while one is open; `CC_FOLDER_PICK_RESULT` stands in for tests (T05.03, T05.04)
 * - GET  /api/projects/:id/claude-md  whether the project's folder is here and holds a CLAUDE.md, `{exists, folderMissing}` (server/routes/projects.ts, T05.02)
 * - PUT  /api/projects/:id/claude-md  create the project's CLAUDE.md from `{text}`; never replaces one (T05.03)
 * - GET  /api/projects/:id/running-sessions  `{count}`: the Claude sessions archiving or deleting the project stops now (server/routes/projects.ts, T15.08)
 * - POST /api/conversations/:taskId/send  a message in a general task's conversation; 202, the reply comes as `replied` (server/routes/conversations.ts, T08.01)
 * - GET  /api/conversations/:taskId  the conversation rebuilt from its transcript, `{messages, transcriptMissing}`
 * - POST /api/conversations/:taskId/open  continue it in a terminal or open a copy in the Claude desktop app (T08.02)
 * - POST /api/claude/start  open a task in the Claude desktop app, or run it in the background, `{taskId, mode: 'desktop' | 'background', prompt?}` → `{cut}` (server/routes/claude.ts, T07.04, T07.05)
 * - POST /api/claude/retry  open the link again for a launch still pending, `{taskId}`
 * - POST /api/claude/stop   end a background run; the task goes to Waiting, `{taskId}` (T07.05)
 * - POST /api/claude/reply  resume a background session with Juan's answer, `{taskId, text}` (T07.06)
 * - POST /api/notebook/send       a message to the Weekly sync Assistant; 202, the notes and the reply arrive as store changes (server/routes/notebook.ts, T10.02)
 * - POST /api/notebook/undo-filed  take a filed note back out, `{entryId}`
 * - POST /api/calendar/refresh    refresh today's meetings from Google Calendar and answer the cache; a refresh already running is joined (server/routes/calendar.ts, T09.04)
 *
 * The session follower (server/claude/follower.ts, T07.03) runs inside the app from startup, writing to the store.
 */
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { existsSync, promises as fs, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import type { Server } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { createAgenda } from './calendar/agenda.ts'
import type { Agenda } from './calendar/agenda.ts'
import { createAssistant } from './notebook/assistant.ts'
import type { Assistant } from './notebook/assistant.ts'
import { sweepPromptFiles } from './claude/cli.ts'
import { createConversations } from './claude/conversation.ts'
import { createCliVersionCheck, readCliVersion } from './claude/version.ts'
import type { Conversations } from './claude/conversation.ts'
import { createFollower } from './claude/follower.ts'
import { hookRoute, hookToken } from './claude/hooks/endpoint.ts'
import { createHookFeed } from './claude/hooks/events.ts'
import { startHooks } from './claude/hooks/start.ts'
import { wireSessions } from './claude/sdk/wire.ts'
import { createRuns, projectHooks } from './claude/runs.ts'
import { createOwnerStop, withSessions } from './claude/sessions/ownerStop.ts'
import type { Runs } from './claude/runs.ts'
import { createStarter } from './claude/start.ts'
import type { Starter } from './claude/start.ts'
import type { Follower } from './claude/follower.ts'
import type { LiveMap } from './claude/live.ts'
import { parseCommand, MAX_TEXT_CHARS } from './command/parse.ts'
import { claudeBin } from './host/locate.ts'
import { logServer } from './host/log.ts'
import { createMachine, importNote } from './host/machine.ts'
import type { ImportFailure } from './host/machine.ts'
import { claudeHome, desktopData, hostEnv } from './host/paths.ts'
import { APP_VERSION } from '../host/version.ts'
import { hostLogPath } from './host/hostLog.ts'
import { isAlive, processStartTime, sameStart } from './host/processes.ts'
import type { HostInfo } from '../shared/host.ts'
import { isRunning } from '../shared/sessions.ts'
import { createRouter, send } from './http/router.ts'
import type { RequestHandler, Route } from './http/router.ts'
import { createSse } from './http/sse.ts'
import type { Sse } from './http/sse.ts'
import { createImporter } from './projects/import.ts'
import type { Classify } from './projects/import.ts'
import { appFolders } from './host/folders.ts'
import { openConversation } from './claude/conversationOpen.ts'
import { createSessionOpener } from './claude/openSession.ts'
import { claudeRoutes, isSessionTarget, openRoute } from './routes/claude.ts'
import { conversationRoutes } from './routes/conversations.ts'
import { transcriptRoutes } from './routes/transcript.ts'
import { notebookRoutes } from './routes/notebook.ts'
import { calendarRoutes } from './routes/calendar.ts'
import { costsRoutes } from './routes/costs.ts'
import { hooksRoutes } from './routes/hooks.ts'
import { folderRoutes } from './routes/folders.ts'
import { openProjectFolder, projectRoutes } from './routes/projects.ts'
import { fileBackend } from './store/backend.ts'
import { resolveFolders, runCommand } from './store/commands/index.ts'
import { finalizeAllPending } from './store/pending.ts'
import { openStore } from './store/store.ts'
import type { Store } from './store/store.ts'

const CLAUDE = process.platform === 'win32' ? 'claude.exe' : 'claude'
/** How long after startup the prompt files are swept a second time. */
const PROMPT_SWEEP_AGAIN_MS = 60_000
const CLAUDE_HOME = path.join(os.homedir(), '.claude')
/** Tools for general-task conversations: read and search only, never edits. */
const CHAT_TOOLS = ['Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch']
/** Background runs may edit files in the project folder; anything else needing approval is denied. */
const RUN_PERMISSION_MODE = 'acceptEdits'
/** Marker Claude ends a background turn with when it needs the user; the dashboard moves the task to Waiting. */
export const NEEDS_INPUT = '[NEEDS INPUT]'
const RUN_SYSTEM_PROMPT = `You are running unattended from a task dashboard; nobody sees your output until your turn ends. If you need a decision or information from the user before you can continue, ask it in your final message and end that message with a line containing exactly ${NEEDS_INPUT}. Do not use that marker otherwise.`

interface Run {
  proc?: ChildProcess
  mode: 'background' | 'terminal' | 'desktop'
  cwd: string
  startedAt: number
  exited?: boolean
  error?: string
  /** Desktop app: the session id it chose, found by matching the new transcript to this run. */
  linkedId?: string
}

const runs = new Map<string, Run>()
const transcriptPaths = new Map<string, string>()

/** Child env without the markers of the Claude Code session that may have started this dev server. */
function childEnv(base: NodeJS.ProcessEnv = process.env) {
  const env = { ...base }
  delete env.CLAUDECODE
  delete env.CLAUDE_CODE_ENTRYPOINT
  delete env.CLAUDE_CODE_SSE_PORT
  return env
}

/** Runs `claude -p` to completion with the prompt on stdin and returns its JSON result. */
function claudePrint(args: string[], cwd: string, prompt: string): Promise<{ text: string; isError: boolean }> {
  return new Promise((resolve, reject) => {
    const proc = spawn(CLAUDE, ['-p', '--output-format', 'json', ...args], { cwd, env: childEnv(), windowsHide: true })
    let out = ''
    let err = ''
    proc.stdout.on('data', (d) => (out += d))
    proc.stderr.on('data', (d) => (err += d))
    proc.on('error', reject)
    proc.on('close', (code) => {
      try {
        const res = JSON.parse(out.trim().split('\n').pop() ?? '')
        resolve({ text: String(res.result ?? ''), isError: !!res.is_error })
      } catch {
        reject(new Error(err.trim() || `claude exited with code ${code}`))
      }
    })
    proc.stdin.end(prompt)
  })
}

/** Starts a background `claude -p` turn that the dashboard follows through the transcript. */
function startBackground(sessionId: string, cwd: string, prompt: string, resume: boolean) {
  const args = ['-p', '--output-format', 'json', '--permission-mode', RUN_PERMISSION_MODE, '--append-system-prompt', RUN_SYSTEM_PROMPT, resume ? '--resume' : '--session-id', sessionId]
  const proc = spawn(CLAUDE, args, { cwd, env: childEnv(), windowsHide: true })
  const run: Run = { proc, mode: 'background', cwd, startedAt: Date.now() }
  let err = ''
  proc.stderr.on('data', (d) => (err += d))
  proc.on('error', (e) => Object.assign(run, { exited: true, error: e.message }))
  proc.on('close', (code) => Object.assign(run, { exited: true, error: code ? err.trim() || `claude exited with code ${code}` : undefined }))
  proc.stdout.resume()
  proc.stdin.end(prompt)
  runs.set(sessionId, run)
}

/** Opens an interactive Claude session in a new terminal window. */
function startTerminal(sessionId: string, cwd: string, prompt: string) {
  if (process.platform !== 'win32') throw new Error('Terminal mode is only wired up for Windows in this POC')
  // Windows Terminal treats ';' as a command separator.
  const proc = spawn('wt.exe', ['-d', cwd, CLAUDE, '--session-id', sessionId, prompt.replace(/;/g, '\\;')], { detached: true, stdio: 'ignore', env: childEnv() })
  proc.unref()
  runs.set(sessionId, { mode: 'terminal', cwd, startedAt: Date.now() })
}

/**
 * Opens a new Claude Code session in the Claude desktop app with the prompt prefilled. The app asks
 * you to confirm the folder and you press send; it picks its own session id, linked later by findDesktopSession.
 */
function startDesktop(sessionId: string, cwd: string, prompt: string) {
  if (process.platform !== 'win32') throw new Error('Desktop mode is only wired up for Windows in this POC')
  openUrl(`claude://code/new?q=${encodeURIComponent(prompt)}&folder=${encodeURIComponent(cwd)}`)
  runs.set(sessionId, { mode: 'desktop', cwd, startedAt: Date.now() })
}

/**
 * Where the desktop app keeps one record per Code session (local_<uuid>.json, pairing its own id with
 * the CLI transcript id). Classic install: %APPDATA%\Claude. Microsoft Store (MSIX) install: redirected
 * into Packages\Claude_*\LocalCache\Roaming\Claude. Same lookup as bot-crossing's claude-code adapter.
 */
function desktopSessionsDir(): string | undefined {
  const roaming = path.join(process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming'), 'Claude')
  const packages = path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local'), 'Packages')
  const candidates = [roaming]
  try {
    for (const e of readdirSync(packages, { withFileTypes: true })) {
      if (e.isDirectory() && e.name.startsWith('Claude_')) candidates.push(path.join(packages, e.name, 'LocalCache', 'Roaming', 'Claude'))
    }
  } catch {
    /* no Store apps */
  }
  return candidates.map((d) => path.join(d, 'claude-code-sessions')).find((d) => existsSync(d))
}

interface DesktopRecord {
  sessionId: string
  cliSessionId?: string
  cwd?: string
  createdAt?: number
  title?: string
}

/** Every desktop session record (the folder nests them by account and organization). */
async function desktopRecords(): Promise<DesktopRecord[]> {
  const root = desktopSessionsDir()
  if (!root) return []
  const out: DesktopRecord[] = []
  const walk = async (dir: string, depth: number) => {
    for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const p = path.join(dir, e.name)
      if (e.isDirectory() && depth < 4) await walk(p, depth + 1)
      else if (e.name.startsWith('local_') && e.name.endsWith('.json')) {
        try {
          out.push(JSON.parse(await fs.readFile(p, 'utf8')))
        } catch {
          /* being written */
        }
      }
    }
  }
  await walk(root, 0)
  return out
}

/** URL that shows this session in the desktop app: navigate to its own thread, or import the CLI transcript. */
async function desktopUrlFor(cliSessionId: string): Promise<{ url: string; via: 'thread' | 'import' }> {
  const rec = (await desktopRecords()).find((r) => r.cliSessionId === cliSessionId && /^local_[0-9a-f-]{36}$/i.test(r.sessionId))
  if (rec) return { url: `claude://claude.ai/epitaxy/${rec.sessionId}`, via: 'thread' }
  return { url: `claude://resume?session=${cliSessionId}`, via: 'import' }
}

function openUrl(url: string) {
  // FileProtocolHandler opens the URL with its registered app, with no shell parsing of '&'.
  spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore' }).unref()
}

async function findTranscript(id: string): Promise<string | undefined> {
  const cached = transcriptPaths.get(id)
  if (cached && existsSync(cached)) return cached
  const root = path.join(CLAUDE_HOME, 'projects')
  for (const dir of await fs.readdir(root).catch(() => [] as string[])) {
    const p = path.join(root, dir, `${id}.jsonl`)
    if (existsSync(p)) {
      transcriptPaths.set(id, p)
      return p
    }
  }
}

/* ------------------------------------------------------- claude projects */

export interface ClaudeProject {
  folder: string
  name: string
  sessions: number
  lastActivityAt: number
  isRepo: boolean
  branch?: string
  claudeMd?: string
}

/** Folders that are not projects: temp and scratch space, app data, the home folder itself. */
function isScratch(folder: string, excluded: string[]) {
  const f = folder.toLowerCase()
  const home = os.homedir().toLowerCase()
  if (f === home || excluded.some((x) => f === x || f.startsWith(x + path.sep))) return true
  return /[\\/](appdata|temp|tmp|scratchpad)([\\/]|$)/i.test(folder)
}

function gitInfo(folder: string): { isRepo: boolean; branch?: string } {
  try {
    const head = readFileSync(path.join(folder, '.git', 'HEAD'), 'utf8').trim()
    return { isRepo: true, branch: head.startsWith('ref: refs/heads/') ? head.slice(16) : head.slice(0, 7) }
  } catch {
    return { isRepo: existsSync(path.join(folder, '.git')) } // a worktree's .git is a file
  }
}

/**
 * Every folder Claude Code has worked in on this machine, like bot-crossing's colony: the `cwd` of
 * each CLI transcript in ~/.claude/projects plus each desktop app session record. Read-only.
 */
async function claudeProjects(excluded: string[]): Promise<ClaudeProject[]> {
  const byFolder = new Map<string, { folder: string; sessions: number; last: number }>()
  const add = (cwd: string | undefined, at: number) => {
    if (!cwd) return
    const key = path.resolve(cwd).toLowerCase()
    const e = byFolder.get(key) ?? { folder: path.resolve(cwd), sessions: 0, last: 0 }
    e.sessions++
    e.last = Math.max(e.last, at)
    byFolder.set(key, e)
  }
  const root = path.join(CLAUDE_HOME, 'projects')
  for (const dir of await fs.readdir(root).catch(() => [] as string[])) {
    for (const f of await fs.readdir(path.join(root, dir)).catch(() => [] as string[])) {
      if (!f.endsWith('.jsonl')) continue
      const p = path.join(root, dir, f)
      const fh = await fs.open(p, 'r').catch(() => undefined)
      if (!fh) continue
      const buf = Buffer.alloc(32 * 1024)
      const { bytesRead } = await fh.read(buf, 0, buf.length, 0)
      await fh.close()
      const m = /"cwd":"((?:[^"\\]|\\.)*)"/.exec(buf.toString('utf8', 0, bytesRead))
      if (m) add(JSON.parse(`"${m[1]}"`), statSync(p).mtimeMs)
    }
  }
  for (const r of await desktopRecords()) add(r.cwd, (r as DesktopRecord & { lastActivityAt?: number }).lastActivityAt ?? r.createdAt ?? 0)

  const out: ClaudeProject[] = []
  for (const e of byFolder.values()) {
    const folder = resolveDir(e.folder)
    if (!folder || isScratch(folder, excluded)) continue
    let claudeMd: string | undefined
    try {
      claudeMd = readFileSync(path.join(folder, 'CLAUDE.md'), 'utf8').slice(0, 50_000)
    } catch {
      /* no CLAUDE.md */
    }
    out.push({ folder, name: path.basename(folder), sessions: e.sessions, lastActivityAt: Math.round(e.last), claudeMd, ...gitInfo(folder) })
  }
  return out.sort((a, b) => b.lastActivityAt - a.lastActivityAt)
}

/* --------------------------------------------------------------- plumbing */

/**
 * The folder as a full, canonical path, or undefined when it is not a directory. Claude Code treats
 * Windows 8.3 short paths (C:\Users\JUANRA~1\…) as suspicious and outside the working folder.
 */
function resolveDir(p?: string) {
  try {
    return p && statSync(p).isDirectory() ? realpathSync.native(p) : undefined
  } catch {
    return undefined
  }
}

export interface AppConfig {
  /** Where store.json and conversations/ live (`CC_DATA`). */
  dataDir: string
  /** The v1 data folder to copy into `dataDir` once, when it has no store (`CC_V1_DATA`, T14.04). */
  v1Dir?: string
  /** The port the server is really listening on, which can differ from `CC_PORT` (`--port`, port 0). */
  port: () => number
  /** The environment the host locations come from (R-OS-4), default `process.env`; tests pass fixture folders. */
  env?: NodeJS.ProcessEnv
  /** Which folders are never projects, default `notProjectKind`. Tests whose folders live under %TEMP% pass their own (T05.01). */
  classify?: Classify
  /** Install Command Center's Claude hooks when the server starts with no hooks record (T12.03). Only the real entries set it, so a test never writes Claude's settings. */
  hooks?: boolean
  /** Refresh today's meetings on a schedule while a tab is open (T09.04). Only the real entries set it, so a test never reaches the real calendar; the refresh route works either way. */
  calendar?: boolean
  /** An event stream opened or closed; `open` is how many are open now. The helper watches it for its idle exit (T20.01). */
  onConnections?: (open: number, change: 'opened' | 'closed') => void
  /** Runs on the open store before anything is served: the helper's sweep of what a dead helper left (T20.02). A rejection is reported like a store that would not open. */
  onOpen?: (store: Store) => Promise<void>
  /** Which helper this is, for `GET /api/host`. The default is this process, as in the browser harness. */
  helper?: { version: string; pid: number; startedAt: number }
}

/** The port a listening server is bound to. */
export function listeningPort(server: Pick<Server, 'address'> | null | undefined): number {
  const address = server?.address()
  if (!address || typeof address === 'string') throw new Error('The server is not listening on a TCP port yet')
  return address.port
}

/** The port once the server is listening, which is after `createApp` returns; gives up after about 10 seconds. */
async function whenListening(port: () => number): Promise<number> {
  for (let attempt = 0; ; attempt++) {
    try {
      return port()
    } catch (e) {
      if (attempt >= 200) throw e
      await new Promise((resolve) => setTimeout(resolve, 50).unref())
    }
  }
}

/** The request handler, `close()` to stop watching the store and save what is pending, how many Claude processes the records say are alive, and `whenOpen`: the store is open and `onOpen` is done (it also resolves when the store could not be opened; the routes say why). */
export type App = RequestHandler & { close(): Promise<void>; liveProcesses(): Promise<number>; heldMessages(): number; whenOpen: Promise<void> }

export function createApp(config: AppConfig): App {
  const { dataDir } = config
  // Opened at startup, so a first start creates cc-store.json right away (T02.02 AC 1).
  let current: Store | undefined
  let importFailure: ImportFailure | undefined
  const backend = fileBackend(dataDir, { log: (message) => void logServer(dataDir, 'store', message), v1Dir: config.v1Dir, onImportFailed: (failure) => (importFailure = failure) })
  const opened = openStore(backend).then((store) => {
    // A process that died mid-Undo left rows that would hide records for good (T02.06 AC 6).
    finalizeAllPending(store)
    return (config.onOpen?.(store) ?? Promise.resolve()).then(() => {
      current = store
      return store
    })
  })
  opened.catch((e: Error) => console.error(`Command Center could not open its data: ${e.message}`))
  const host = hostEnv(config.env)
  // A crash mid-call leaves its prompt file (Juan's instructions) behind. A file under a minute old may belong to a call of
  // another server running now, so the sweep runs again a minute later to catch one left just before a quick restart (BUG-055).
  const sweep = () => void sweepPromptFiles(dataDir).catch(() => undefined)
  sweep()
  const sweepAgain = setTimeout(sweep, PROMPT_SWEEP_AGAIN_MS)
  sweepAgain.unref()
  // The folders Claude worked in become projects: now, and every two minutes (T05.01).
  const ready = opened.then((store) => {
    const importer = createImporter({ claudeHome: claudeHome(host).path, desktopDir: desktopData(host).path, dataDir, store, classify: config.classify })
    importer.start()
    return { store, importer }
  })
  ready.catch(() => {}) // `opened` reported why; the routes answer 500 from it
  // The LiveMaps of the follower and of the conversations: a tab that connects is told what they hold (CR07.03-01).
  const liveMaps: LiveMap[] = []
  let hub: Promise<Sse> | undefined
  let agenda: Agenda | undefined
  // Meetings are refreshed while a tab is connected, which is what the event stream says (T09.04).
  const onConnections = (open: number, change: 'opened' | 'closed') => {
    config.onConnections?.(open, change)
    if (!config.calendar) return
    if (change === 'opened') agenda?.connected(open)
    else agenda?.disconnected(open)
  }
  const sse = () => (hub ??= opened.then((store) => createSse(store, { live: () => Object.assign({}, ...liveMaps.map((map) => map.all())), onConnections })))
  const publish = (name: 'live' | 'event' | 'replied') => (data: object) => void sse().then((events) => events.publish(name, data))
  const conversations = path.join(dataDir, 'conversations')
  // The chat sessions the app runs write their own tasks' status (T15.06), so the follower below leaves those tasks alone.
  const sessions = wireSessions({
    store: opened,
    env: config.env,
    publishLive: publish('live'),
    publishEvent: publish('event'),
    publishChat: (sessionId, change) => void sse().then((events) => events.chat(sessionId, change)),
    conversations,
    log: (message) => void logServer(dataDir, 'sessions', message),
  })
  liveMaps.push(sessions.live)
  // Follows every linked Claude session from startup on, with or without a tab open (R-CL-20, ADR-005).
  const hookFeed = createHookFeed()
  const following: Promise<Follower | undefined> = opened.then(
    (store) => {
      const follower = createFollower({
        store,
        home: claudeHome(host).path,
        desktopDir: () => {
          const desktop = desktopData(host)
          return desktop.state === 'found' ? desktop.path : undefined
        },
        publishLive: publish('live'),
        publishEvent: publish('event'),
        hooks: hookFeed,
        managed: sessions.manages,
      })
      liveMaps.push(follower.live)
      follower.start()
      return follower
    },
    () => undefined,
  )
  const talking: Promise<Conversations> = opened.then((store) => {
    const talk = createConversations({
      store,
      home: claudeHome(host).path,
      cwd: conversations,
      claude: () => ({ bin: claudeBin(hostEnv(config.env)).path, dataDir, env: childEnv(config.env) }),
      publishLive: publish('live'),
      publishReplied: publish('replied'),
    })
    liveMaps.push(talk.live)
    return talk
  })
  talking.catch(() => {}) // `opened` reported why; the routes answer 500 from it
  const assisting: Promise<Assistant> = opened.then((store) =>
    createAssistant({ store, home: claudeHome(host).path, cwd: path.join(dataDir, 'notebooks', 'weekly-sync'), claude: () => ({ bin: claudeBin(hostEnv(config.env)).path, dataDir, env: childEnv(config.env) }) }),
  )
  assisting.catch(() => {}) // `opened` reported why; the routes answer 500 from it
  const calendarAgenda: Promise<Agenda> = opened.then((store) => {
    agenda = createAgenda({ store, home: claudeHome(host).path, cwd: conversations, claude: () => ({ bin: claudeBin(hostEnv(config.env)).path, dataDir, env: childEnv(config.env) }) })
    return agenda
  })
  calendarAgenda.catch(() => {}) // `opened` reported why; the routes answer 500 from it
  const opening = opened.then((store) => createSessionOpener({ store, host }))
  opening.catch(() => {}) // `opened` reported why; the routes answer 500 from it
  const starting: Promise<Starter> = opened.then((store) => createStarter({ store, host }))
  starting.catch(() => {}) // `opened` reported why; the routes answer 500 from it
  // Background runs (T07.05): the ones a previous server started and that are still alive are picked up here.
  const running: Promise<{ runs: Runs; hooks: ReturnType<typeof projectHooks> }> = opened.then((store) => {
    const log = (message: string) => void logServer(dataDir, 'runs', message)
    const asked = (config.env ?? process.env).CC_REPLY_GRACE_MS // e2e only: a slow machine
    const grace = /^\d{1,6}$/.test(asked ?? '') ? Number(asked) : undefined
    const runs = createRuns({ store, host, env: config.env, log, replyGraceMs: grace })
    runs.adopt().catch((e: Error) => log(`Could not adopt background runs: ${e.message}`))
    const sessionStops = createOwnerStop({ store, manager: sessions.manager, log: (message) => void logServer(dataDir, 'sessions', message) })
    return { runs, hooks: withSessions(projectHooks(store, runs.stop, log), sessionStops) }
  })
  running.catch(() => {}) // `opened` reported why; the routes answer 500 from it
  const runsOnly = running.then((r) => r.runs)
  runsOnly.catch(() => {})
  const cliVersion = createCliVersionCheck((exe) => readCliVersion(exe, host.env))
  const checkVersion = () => cliVersion.refresh(claudeBin(host).found ? claudeBin(host).path : undefined)
  checkVersion().catch(() => {})
  const machine = createMachine(dataDir, host, () => current?.get().meta.hooks, () => agenda?.row(), cliVersion.current, () => importNote(current?.get().meta.importedV1, importFailure))
  const hooksLog = (message: string) => void logServer(dataDir, 'hooks', message)
  if (config.hooks) {
    opened.then((store) => whenListening(config.port).then((port) => startHooks({ store, port, dataDir, claudeHome: claudeHome(host).path, log: hooksLog }))).catch(() => undefined)
  }

  const helper = config.helper ?? { version: APP_VERSION, pid: process.pid, startedAt: Date.now() }
  const routes: Route[] = [
    { method: 'GET', path: '/api/health', handler: ({ res }) => send(res, 200, { ok: true }) },

    hookRoute({ feed: hookFeed, token: () => hookToken(dataDir), store: opened, follower: following, log: (message) => void logServer(dataDir, 'hooks', message) }),

    { method: 'GET', path: '/api/machine', handler: ({ res }) => send(res, 200, machine.machineReport()) },

    {
      method: 'GET',
      path: '/api/host',
      handler: async ({ res }) => {
        const { sessions } = (await opened).get()
        const info: HostInfo = { ...helper, logPath: hostLogPath(dataDir), dataPath: dataDir, activeSessions: sessions.filter(isRunning).length }
        return send(res, 200, info)
      },
    },

    { method: 'POST', path: '/api/machine/check', handler: async ({ res }) => (await checkVersion().catch(() => {}), send(res, 200, machine.recheck())) },

    {
      method: 'GET',
      path: '/api/state',
      handler: async ({ res }) => {
        const store = await opened
        return send(res, 200, { store: store.get(), rev: store.rev() })
      },
    },

    {
      method: 'POST',
      path: '/api/commands',
      handler: async ({ req, res, body }) => {
        const resolved = await resolveFolders(body, await appFolders(dataDir))
        // A delete belongs to the tab that made it, if that tab's event stream is still open.
        const conn = req.headers['x-cc-conn']
        const connId = typeof conn === 'string' && (await sse()).has(conn) ? conn : undefined
        const outcome = 'status' in resolved ? resolved : runCommand(await opened, resolved.body, Date.now(), (await running).hooks, connId)
        // An archive or delete answers once its runs are stopped, so a failure to stop one can come with the answer.
        const failures = outcome.status === 200 && outcome.stops ? await outcome.stops : []
        return send(res, outcome.status, failures.length ? { ...outcome.body, stopFailures: failures } : outcome.body)
      },
    },

    {
      method: 'POST',
      path: '/api/command/parse',
      handler: async ({ res, body }) => {
        const { text, currentProjectId } = (body ?? {}) as { text?: unknown; currentProjectId?: unknown }
        if (typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT_CHARS) return send(res, 400, { error: `Give a sentence of up to ${MAX_TEXT_CHARS} characters.` })
        if (currentProjectId !== undefined && typeof currentProjectId !== 'string') return send(res, 400, { error: 'currentProjectId must be text.' })
        // Claude runs in our own conversations folder, which project import skips, never in a project.
        await fs.mkdir(conversations, { recursive: true })
        const claude = { bin: claudeBin(hostEnv(config.env)).path, dataDir, env: childEnv(config.env) }
        return send(res, 200, await parseCommand({ text, currentProjectId }, { store: (await opened).get(), claude, cwd: conversations }))
      },
    },

    { method: 'GET', path: '/api/events', handler: async ({ req, res }) => (await sse()).connect(req, res) },

    ...sessions.routes,

    ...folderRoutes(ready, config.env),

    ...projectRoutes(opened),

    ...conversationRoutes(talking, async (taskId, as) =>
      openConversation({ store: await opened, home: claudeHome(host).path, cwd: conversations, bin: () => claudeBin(hostEnv(config.env)).path, host }, taskId, as),
    ),

    ...claudeRoutes(starting, runsOnly),

    ...costsRoutes(dataDir),

    ...transcriptRoutes(opened, () => claudeHome(host).path),

    ...notebookRoutes(assisting),

    ...calendarRoutes(calendarAgenda),

    ...hooksRoutes(async () => ({ store: await opened, port: await whenListening(config.port), dataDir, claudeHome: claudeHome(host).path, log: hooksLog })),

    {
      method: 'POST',
      path: '/api/chat',
      handler: async ({ res, body }) => {
        const { sessionId, text, resume } = body as { sessionId: string; text: string; resume: boolean }
        await fs.mkdir(conversations, { recursive: true })
        const r = await claudePrint([resume ? '--resume' : '--session-id', sessionId, '--allowedTools', ...CHAT_TOOLS], conversations, text)
        return send(res, 200, r)
      },
    },

    {
      method: 'POST',
      path: '/api/run',
      handler: ({ res, body }) => {
        const { sessionId, folder, prompt, mode } = body as { sessionId: string; folder?: string; prompt: string; mode: 'background' | 'terminal' | 'desktop' }
        const cwd = resolveDir(folder)
        if (!cwd) return send(res, 400, { error: folder ? `Folder not found: ${folder}` : 'This project has no folder yet' })
        if (mode === 'desktop') startDesktop(sessionId, cwd, prompt)
        else if (mode === 'terminal') startTerminal(sessionId, cwd, prompt)
        else startBackground(sessionId, cwd, prompt, false)
        return send(res, 200, { ok: true })
      },
    },

    {
      method: 'POST',
      path: '/api/reply',
      handler: ({ res, body }) => {
        const { sessionId, folder, text } = body as { sessionId: string; folder?: string; text: string }
        const cwd = runs.get(sessionId)?.cwd ?? resolveDir(folder)
        if (!cwd) return send(res, 400, { error: 'Folder not found for this session' })
        if (runs.get(sessionId)?.proc && !runs.get(sessionId)!.exited) return send(res, 409, { error: 'Claude is still working on this session' })
        startBackground(sessionId, cwd, text, true)
        return send(res, 200, { ok: true })
      },
    },

    {
      method: 'GET',
      path: '/api/claude-projects',
      // Our own conversations folder is Claude's workspace for general tasks, not a project.
      handler: async ({ res }) => send(res, 200, await claudeProjects([conversations.toLowerCase(), (resolveDir(conversations) ?? '').toLowerCase()].filter(Boolean))),
    },

    {
      method: 'POST',
      path: '/api/open',
      handler: async ({ res, body }) => {
        const { target: opens, projectId, sessionId } = body as { target?: string; projectId?: unknown; sessionId: string }
        if (opens === 'folder') return openProjectFolder(opened, res, projectId, host)
        if (isSessionTarget(opens)) return openRoute(res, await opening, body)
        // "Open in Claude": show the session in the desktop app.
        const id = runs.get(sessionId)?.linkedId ?? sessionId
        if (!/^[0-9a-f-]{36}$/i.test(id) || !(await findTranscript(id))) return send(res, 404, { error: 'Claude hasn’t saved this session yet' })
        const target = await desktopUrlFor(id)
        openUrl(target.url)
        return send(res, 200, target)
      },
    },
  ]

  const close = () => {
    clearTimeout(sweepAgain)
    agenda?.close()
    void running.then(({ runs }) => runs.close(), () => undefined)
    // Every chat session's `claude` ends with the server, its queue paused, before the follower and the store stop (CR15.06-01).
    return sessions
      .closeAll()
      .catch(() => undefined)
      .then(() => following)
      .then((follower) => follower?.stop())
      .then(() => hub?.then((events) => events.close(), () => undefined))
      .then(() => ready.then(({ importer }) => importer.stop(), () => undefined))
      .then(() => opened.then((store) => store.close(), () => undefined))
  }
  // Task runs and chat sessions record the pid of the `claude` they started (T07.03, T15.02).
  // A pid alone is no identity: one the system gave to another program after ours ended must not keep the helper up (CR20.01-01).
  // The start time of a live process does not change, so each pid is read once, and forgotten when the process is gone.
  const ours = new Map<string, boolean>()
  const isOurs = async (pid: number, startedAt: number): Promise<boolean> => {
    const key = `${pid}:${startedAt}`
    if (!isAlive(pid)) {
      ours.delete(key)
      return false
    }
    const known = ours.get(key)
    if (known !== undefined) return known
    const same = sameStart(startedAt, await processStartTime(pid, host))
    ours.set(key, same)
    return same
  }
  const liveProcesses = async () => {
    const { tasks, sessions } = current?.get() ?? { tasks: [], sessions: [] }
    const runs = tasks.filter((task) => task.session?.pid !== undefined && isAlive(task.session.pid)).length
    const chats = await Promise.all(sessions.map(async (s) => s.pid !== undefined && (s.pidStartedAt === undefined ? isAlive(s.pid) : await isOurs(s.pid, s.pidStartedAt))))
    return runs + chats.filter(Boolean).length
  }
  return Object.assign(createRouter(routes, { port: config.port }), { close, liveProcesses, heldMessages: sessions.held, whenOpen: opened.then(() => undefined, () => undefined) })
}
