/**
 * A small client for the terminal WebSocket `/api/terminal/:sessionId` (T17.01; the frames and close codes are
 * documented in `server/routes/terminal.ts`). The terminal pane (T17.02) and the tests use it.
 *
 * In the app's page it needs nothing: the page's own origin is the helper's, and the browser sends its Origin. A Node
 * client (a test, a QA script) sends no Origin, so it gives `baseUrl` and the helper's `token`, which travels in the
 * `x-cc-host-token` header and never in the URL.
 */

const CLOSE_EXIT = 4000
const CLOSE_REFUSED = 4001
const TOKEN_HEADER = 'x-cc-host-token'
const TERMINAL_PATH = '/api/terminal/'

/** Why the connection ended. */
export type TerminalEnd =
  /** The terminal's `claude` ended with this exit code. */
  | { kind: 'exit'; code: number }
  /** `open` was refused; `reason` is written for Juan ("This session is already open in the chat"). */
  | { kind: 'refused'; reason: string }
  /** The socket closed for another reason: the helper went away, or a frame was refused. */
  | { kind: 'closed'; reason: string }

export interface TerminalOptions {
  /** `ws://127.0.0.1:<port>`; the page's own origin when absent. */
  baseUrl?: string
  /** The helper's token, for a client that sends no Origin. */
  token?: string
}

export interface TerminalConnection {
  /** Starts the terminal when none runs, then streams it. `cols` and `rows` are its size (80 x 24 when absent). */
  open(cols?: number, rows?: number): void
  /** Keystrokes, at most 64 KB per call. */
  send(text: string): void
  resize(cols: number, rows: number): void
  /** Output as it arrives, the buffered output first. Returns how to stop listening. */
  onData(listener: (text: string) => void): () => void
  /** Called once, when the connection ends. */
  onExit(listener: (end: TerminalEnd) => void): void
  close(): void
}

/** The WebSocket base URL of the page that is running. */
function pageBase(): string {
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`
}

export function connectTerminal(sessionId: string, { baseUrl = pageBase(), token }: TerminalOptions = {}): TerminalConnection {
  const url = `${baseUrl}${TERMINAL_PATH}${encodeURIComponent(sessionId)}`
  // Node's WebSocket (and no browser's) takes request headers as its second argument.
  const socket = token === undefined ? new WebSocket(url) : new WebSocket(url, { headers: { [TOKEN_HEADER]: token } } as unknown as string[])
  const listeners = new Set<(text: string) => void>()
  const enders: ((end: TerminalEnd) => void)[] = []
  /** Frames sent before the socket opened. */
  const waiting: string[] = []
  let ended: TerminalEnd | undefined

  const sendFrame = (frame: object) => {
    const text = JSON.stringify(frame)
    if (socket.readyState === WebSocket.OPEN) socket.send(text)
    else if (socket.readyState === WebSocket.CONNECTING) waiting.push(text)
  }
  socket.onopen = () => waiting.splice(0).forEach((text) => socket.send(text))
  socket.onmessage = (event) => {
    if (typeof event.data === 'string') for (const listener of [...listeners]) listener(event.data)
  }
  socket.onclose = (event) => {
    ended = event.code === CLOSE_EXIT ? { kind: 'exit', code: Number(event.reason.replace('exit:', '')) } : event.code === CLOSE_REFUSED ? { kind: 'refused', reason: event.reason } : { kind: 'closed', reason: event.reason }
    for (const listener of enders.splice(0)) listener(ended)
  }

  return {
    open: (cols, rows) => sendFrame({ t: 'open', ...(cols !== undefined && rows !== undefined ? { cols, rows } : {}) }),
    send: (text) => sendFrame({ t: 'in', d: text }),
    resize: (cols, rows) => sendFrame({ t: 'resize', cols, rows }),
    onData(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    onExit(listener) {
      if (ended) listener(ended)
      else enders.push(listener)
    },
    close: () => socket.close(),
  }
}
