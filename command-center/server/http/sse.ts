/**
 * `GET /api/events`, the server-sent events stream every open tab listens to (ADR-003, architecture §4).
 *
 * Messages (`event:` name, JSON `data:`):
 * - `hello`      `{connId, rev}` first; the tab sends `connId` as `x-cc-conn` with its commands
 * - `changes`    a StoreChange: the records and fields a command or the follower changed
 * - `reload`     `{rev}` the file was edited by hand; the tab fetches the state again
 * - `live`       `{taskId, ...}` live session details that are never stored (architecture §3)
 * - `event`      `{kind, ...}` something worth a toast (a question, a finished run)
 * - `heartbeat`  `{}` every 15 s, so a tab can tell a quiet server from a lost one
 *
 * A pending delete (Undo toast) belongs to the connection that made it: when that connection closes the
 * delete is finalized, so none survives a closed or reloaded tab (architecture §4.1, Q-047).
 */
import { randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Store, StoreChange } from '../store/store.ts'
import { runCommand } from '../store/commands/index.ts'

export const HEARTBEAT_MS = 15_000

export interface Sse {
  /** Answers one `GET /api/events` request and keeps it open. */
  connect(req: IncomingMessage, res: ServerResponse): void
  /** True while a connection with this id is open. */
  has(connId: string): boolean
  /** Sends a `live` or `event` message to every tab. */
  publish(name: 'live' | 'event', data: object): void
  /** Finalizes what each open connection owns and ends them all. */
  close(): void
}

interface Connection {
  id: string
  res: ServerResponse
  heartbeat: NodeJS.Timeout
}

export function createSse(store: Store, { heartbeatMs = HEARTBEAT_MS } = {}): Sse {
  const connections = new Map<string, Connection>()

  const write = (conn: Connection, name: string, data: object) => {
    if (conn.res.writableEnded || conn.res.destroyed) return
    conn.res.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`)
  }
  const broadcast = (name: string, data: object) => connections.forEach((conn) => write(conn, name, data))

  const unsubscribe = store.subscribe((change: StoreChange) => {
    if (change.type === 'reload') broadcast('reload', { rev: change.rev })
    else broadcast('changes', change)
  })

  /** Forgets the connection and finalizes the pending deletes it made. */
  const drop = (conn: Connection) => {
    if (!connections.delete(conn.id)) return
    clearInterval(conn.heartbeat)
    for (const pending of store.get().pendingDeletes.filter((d) => d.connId === conn.id)) {
      runCommand(store, { type: 'pendingDelete.finalize', payload: { id: pending.id } })
    }
  }

  return {
    connect(req, res) {
      req.socket.setTimeout(0)
      req.socket.setNoDelay(true)
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive' })
      const conn: Connection = { id: randomUUID(), res, heartbeat: setInterval(() => write(conn, 'heartbeat', {}), heartbeatMs) }
      connections.set(conn.id, conn)
      res.on('close', () => drop(conn))
      write(conn, 'hello', { connId: conn.id, rev: store.rev() })
    },
    has: (connId) => connections.has(connId),
    publish: (name, data) => broadcast(name, data),
    close() {
      unsubscribe()
      for (const conn of [...connections.values()]) {
        drop(conn)
        conn.res.end()
      }
    },
  }
}
