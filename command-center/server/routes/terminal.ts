/**
 * The terminal WebSocket, `/api/terminal/:sessionId` on the helper (architecture §5.2, §8; T17.01). `guardUpgrades`
 * has already checked Host, Origin and the token (`server/http/wsGuard.ts`) when a request gets here; this file
 * refuses an id the store does not know before anything starts, then bridges one socket to the session's terminal.
 *
 * Frames: text from the server is the terminal's output, the buffered output first. From the client, JSON:
 * `{ t: 'open', cols?, rows? }` starts the terminal when none runs (and attaches) once the session's switches have settled and its view is the terminal,`{ t: 'in', d }` sends keystrokes
 * (at most 64 KB), `{ t: 'resize', cols, rows }`. The server has no frame of its own, so what the pane must be told
 * leaves as a close code: 4000 with reason `exit:<code>` when the terminal ended, 4001 with the reason when `open` was
 * refused (the session's view is the chat, the folder is gone, Claude is not installed), 1009 for too much input and
 * 1008 for a frame it does not understand. Output and input are never logged.
 */
import { WebSocketServer } from 'ws'
import type { RawData, WebSocket } from 'ws'
import type { ClaudeSession } from '../../shared/model.ts'
import type { PtyManager } from '../claude/pty/manager.ts'
import { refuseUpgrade } from '../http/wsGuard.ts'
import type { UpgradeRoute } from '../http/wsGuard.ts'

/** The path every terminal socket lives under; the id follows. */
export const TERMINAL_PATH = '/api/terminal/'
/** The most keystrokes one `in` frame may carry. */
export const INPUT_CAP = 64 * 1024
export const CLOSE_EXIT = 4000
export const CLOSE_REFUSED = 4001
const CLOSE_TOO_BIG = 1009
const CLOSE_BAD_FRAME = 1008
const CLOSE_NOT_TEXT = 1003
/** What `open` uses when the pane does not say how big it is yet. */
const DEFAULT_COLS = 80
const DEFAULT_ROWS = 24
const MAX_SIDE = 1000
/** A close reason may not pass 123 bytes. */
const REASON_CAP = 120

const isSide = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_SIDE

/** The session id in `/api/terminal/<id>`, or undefined when there is none or it is not a clean single segment. */
function sessionIdOf(req: { url?: string }): string | undefined {
  try {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost')
    const id = decodeURIComponent(pathname.slice(TERMINAL_PATH.length))
    return id && !id.includes('/') ? id : undefined
  } catch {
    return undefined
  }
}

type Frame = { t: 'open'; cols: number; rows: number } | { t: 'in'; d: string } | { t: 'resize'; cols: number; rows: number }

/** The frame in `raw`, or why it is refused. */
function parseFrame(raw: RawData, isBinary: boolean): { frame: Frame } | { close: number; reason: string } {
  if (isBinary) return { close: CLOSE_NOT_TEXT, reason: 'Text frames only' }
  let value: unknown
  try {
    value = JSON.parse(raw.toString())
  } catch {
    return { close: CLOSE_BAD_FRAME, reason: 'Not JSON' }
  }
  const frame = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  if (frame.t === 'in' && typeof frame.d === 'string') return Buffer.byteLength(frame.d, 'utf8') > INPUT_CAP ? { close: CLOSE_TOO_BIG, reason: 'Input is limited to 64 KB' } : { frame: { t: 'in', d: frame.d } }
  if (frame.t === 'resize' && isSide(frame.cols) && isSide(frame.rows)) return { frame: { t: 'resize', cols: frame.cols, rows: frame.rows } }
  if (frame.t === 'open' && (frame.cols === undefined || isSide(frame.cols)) && (frame.rows === undefined || isSide(frame.rows))) {
    return { frame: { t: 'open', cols: (frame.cols as number | undefined) ?? DEFAULT_COLS, rows: (frame.rows as number | undefined) ?? DEFAULT_ROWS } }
  }
  return { close: CLOSE_BAD_FRAME, reason: 'Unknown frame' }
}

/** What the socket needs to know about the session's view: where it is, and when no switch is still moving it. */
export interface ViewGate {
  /** The view a session is in now, or undefined when the store does not know it. */
  viewOf(sessionId: string): ClaudeSession['view'] | undefined
  /** Resolves once no switch of the session is running or waiting. */
  settled(sessionId: string): Promise<void>
}

/** Bridges one socket to the terminal of `sessionId`. */
function serve(ws: WebSocket, terminals: PtyManager, gate: ViewGate, sessionId: string) {
  let detach: (() => void) | undefined
  let unsubscribeExit: (() => void) | undefined

  /** Starts listening to the running terminal: its buffered output goes first, with no gap before the live data. */
  function bind() {
    if (detach) return
    const attached = terminals.attach(sessionId, (data) => ws.send(data))
    if (!attached) return
    detach = attached.detach
    unsubscribeExit = terminals.onExit(sessionId, (code) => ws.close(CLOSE_EXIT, `exit:${code}`))
    if (attached.buffer) ws.send(attached.buffer)
  }

  async function handle(raw: RawData, isBinary: boolean) {
    const parsed = parseFrame(raw, isBinary)
    if ('close' in parsed) return ws.close(parsed.close, parsed.reason)
    const { frame } = parsed
    if (frame.t === 'in') terminals.write(sessionId, frame.d)
    else if (frame.t === 'resize') terminals.resize(sessionId, frame.cols, frame.rows)
    else {
      // A switch opens the terminal itself and saves the view only after it succeeded: wait for the switches of the session to settle, so a socket
      // that opens late, once the view is back in the chat, does not start a terminal (BUG-133).
      await gate.settled(sessionId)
      if (ws.readyState !== ws.OPEN) return
      if (gate.viewOf(sessionId) !== 'terminal') return ws.close(CLOSE_REFUSED, 'This session is not in the terminal view')
      const opened = await terminals.open(sessionId, frame.cols, frame.rows)
      if (ws.readyState !== ws.OPEN) return
      if (opened.ok) bind()
      else ws.close(CLOSE_REFUSED, opened.error.slice(0, REASON_CAP))
    }
  }

  // Frames are handled one after another, so keystrokes sent right after `open` wait for the terminal to start.
  let queue: Promise<void> = Promise.resolve()
  ws.on('message', (raw, isBinary) => void (queue = queue.then(() => handle(raw, isBinary)).catch(() => ws.close(CLOSE_BAD_FRAME, 'Could not handle that frame'))))
  ws.on('close', () => {
    detach?.()
    unsubscribeExit?.()
  })
  ws.on('error', () => ws.terminate())
  bind()
}

/** The upgrade route for `TERMINAL_PATH`. `terminals` and `gate` resolve once the store is open. */
export function terminalRoute(terminals: Promise<PtyManager>, gate: Promise<ViewGate>): UpgradeRoute {
  const server = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 2 * INPUT_CAP })
  return (req, socket, head) => {
    void Promise.all([terminals, gate]).then(
      ([manager, views]) => {
        const sessionId = sessionIdOf(req)
        if (sessionId === undefined || !manager.known(sessionId)) return refuseUpgrade(socket, 404, 'That session is not here any more.')
        server.handleUpgrade(req, socket, head, (ws) => serve(ws, manager, views, sessionId))
      },
      () => refuseUpgrade(socket, 503, 'Command Center could not open its data'),
    )
  }
}
