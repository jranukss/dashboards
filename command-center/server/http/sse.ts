/**
 * `GET /api/events`, the server-sent events stream every open tab listens to (ADR-003, architecture §4).
 *
 * Messages (`event:` name, JSON `data:`):
 * - `hello`      `{connId, rev}` first; the tab sends `connId` as `x-cc-conn` with its commands
 * - `changes`    a StoreChange: the records and fields a command or the follower changed
 * - `reload`     `{rev}` the file was edited by hand; the tab fetches the state again
 * - `live`       `{taskId, ...}` live session details that are never stored (architecture §3). A tab that
 *                connects gets one per entry of the LiveMaps right after `hello`, marked `snapshot: true`, so a
 *                session that does not change still shows its line after a reload (CR07.03-01). No other tab gets them.
 * - `event`      `{kind, ...}` something worth a toast (a question, a finished run)
 * - `replied`    `{taskId, at}` Claude's reply in a general task's conversation was saved (T08.01)
 * - `heartbeat`  `{}` every 15 s, so a tab can tell a quiet server from a lost one
 *
 * A pending delete (Undo toast) belongs to the connection that made it. When that connection closes the
 * delete is finalized after a grace period, so none survives a closed or reloaded tab, but a brief
 * network blip, sleep or server restart does not make a visible Undo useless (architecture §4.1, Q-047).
 * A tab keeps its connection id for the life of the page: it asks for it again with `?conn=<id>` when
 * it reconnects, and a reconnect inside the grace period cancels the finalize.
 */
import { randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { LiveEntry } from '../../shared/live.ts'
import type { Store, StoreChange } from '../store/store.ts'
import { finalizeAllPending } from '../store/pending.ts'

export const HEARTBEAT_MS = 15_000

/** How long a closed connection's pending deletes wait for it to come back. */
export const GRACE_MS = 30_000

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface Sse {
  /** Answers one `GET /api/events` request and keeps it open. */
  connect(req: IncomingMessage, res: ServerResponse): void
  /** True while a connection with this id is open or inside its grace period. */
  has(connId: string): boolean
  /** Sends a `live`, `event` or `replied` message to every tab. */
  publish(name: 'live' | 'event' | 'replied', data: object): void
  /** Ends every connection, clears the grace timers and finalizes every pending delete at once. */
  close(): void
}

interface Connection {
  id: string
  res: ServerResponse
  heartbeat: NodeJS.Timeout
}

export interface SseOptions {
  heartbeatMs?: number
  graceMs?: number
  /** Every live entry now, by task id: what a connecting tab is told (the follower's and the conversations' LiveMaps). */
  live?: () => Record<string, LiveEntry>
  /** A tab opened or closed its stream; `open` is how many are open now (the calendar refreshes only while one is, T09.04). */
  onConnections?: (open: number, change: 'opened' | 'closed') => void
}

export function createSse(store: Store, { heartbeatMs = HEARTBEAT_MS, graceMs = GRACE_MS, live = () => ({}), onConnections }: SseOptions = {}): Sse {
  const connections = new Map<string, Connection>()
  /** Closed connections whose pending deletes are waiting to be finalized. */
  const grace = new Map<string, NodeJS.Timeout>()

  const write = (conn: Connection, name: string, data: object) => {
    if (conn.res.writableEnded || conn.res.destroyed) return
    conn.res.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`)
  }
  const broadcast = (name: string, data: object) => connections.forEach((conn) => write(conn, name, data))

  const unsubscribe = store.subscribe((change: StoreChange) => {
    if (change.type === 'reload') broadcast('reload', { rev: change.rev })
    else broadcast('changes', change)
  })

  /** Forgets the connection; its pending deletes are finalized after the grace period unless it comes back. */
  const drop = (conn: Connection) => {
    if (connections.get(conn.id) !== conn) return
    connections.delete(conn.id)
    clearInterval(conn.heartbeat)
    onConnections?.(connections.size, 'closed')
    grace.set(
      conn.id,
      setTimeout(() => {
        grace.delete(conn.id)
        finalizeAllPending(store, conn.id)
      }, graceMs),
    )
  }

  /** The id the tab asked for, when it is one we know: open now (a stale stream is replaced) or in its grace period. */
  const requestedId = (req: IncomingMessage) => {
    const asked = new URL(req.url ?? '/', 'http://localhost').searchParams.get('conn')
    return asked && UUID.test(asked) && (connections.has(asked) || grace.has(asked)) ? asked : undefined
  }

  return {
    connect(req, res) {
      req.socket.setTimeout(0)
      req.socket.setNoDelay(true)
      const id = requestedId(req) ?? randomUUID()
      clearTimeout(grace.get(id))
      grace.delete(id)
      const stale = connections.get(id)
      if (stale) {
        connections.delete(id)
        clearInterval(stale.heartbeat)
        stale.res.end()
      }
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive' })
      const conn: Connection = { id, res, heartbeat: setInterval(() => write(conn, 'heartbeat', {}), heartbeatMs) }
      connections.set(id, conn)
      res.on('close', () => drop(conn))
      write(conn, 'hello', { connId: id, rev: store.rev() })
      for (const [taskId, entry] of Object.entries(live())) write(conn, 'live', { taskId, ...entry, snapshot: true })
      onConnections?.(connections.size, 'opened')
    },
    has: (connId) => connections.has(connId) || grace.has(connId),
    publish: (name, data) => broadcast(name, data),
    close() {
      unsubscribe()
      grace.forEach((timer) => clearTimeout(timer))
      grace.clear()
      for (const conn of [...connections.values()]) {
        connections.delete(conn.id)
        clearInterval(conn.heartbeat)
        conn.res.end()
      }
      finalizeAllPending(store)
    },
  }
}
