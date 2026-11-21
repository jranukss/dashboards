/**
 * Puts the chat session manager into the server (T15.06): the lock, the owned-process registry and the manager
 * itself, built once the store is open, and the test-only route that lets e2e tests drive a fake-SDK session before
 * the session routes exist (T15.07). `createApp` calls this in one place.
 */
import type { SessionEvent } from '../../../shared/live.ts'
import { resolveFolder } from '../../host/folders.ts'
import { hostEnv } from '../../host/paths.ts'
import type { Route } from '../../http/router.ts'
import { send } from '../../http/router.ts'
import { createSession } from '../../store/commands/sessions.ts'
import type { Store } from '../../store/store.ts'
import { createLiveMap } from '../live.ts'
import type { LiveMap } from '../live.ts'
import { createOwned } from '../owned.ts'
import { createSessionLock } from '../sessions/lock.ts'
import { createChatManager } from './manager.ts'
import type { ChatManager } from './manager.ts'

/** The longest message the test route takes. */
const TEXT_MAX = 20_000

export interface SessionWiringDeps {
  store: Promise<Store>
  env?: NodeJS.ProcessEnv
  publishLive: (message: object) => void
  publishEvent: (event: SessionEvent) => void
  log: (message: string) => void
}

export interface SessionWiring {
  /** Live details of the tasks whose sessions run in the app. */
  live: LiveMap
  manager: Promise<ChatManager>
  /** Whether the manager runs this app session now; the follower leaves its task alone meanwhile. */
  manages(appSessionId: string): boolean
  /** Paused messages held now: the helper does not idle out while there are any. */
  held(): number
  routes: Route[]
}

export function wireSessions({ store, env, publishLive, publishEvent, log }: SessionWiringDeps): SessionWiring {
  const host = hostEnv(env)
  const live = createLiveMap(publishLive)
  let running: ChatManager | undefined
  const manager = store.then((opened) => {
    running = createChatManager({ store: opened, lock: createSessionLock(), owned: createOwned({ store: opened, host, log }), live, host, publishEvent, log })
    return running
  })
  manager.catch(() => {}) // the store reported why; the routes answer 500 from it

  const routes: Route[] = []
  if ((env ?? process.env).CC_FAKE_SDK === '1') routes.push(sendRoute(store, manager))
  return { live, manager, manages: (id) => running?.isOpen(id) ?? false, held: () => running?.heldMessages() ?? 0, routes }
}

/**
 * `POST /api/test/session-send` `{ taskId, text }`: runs `text` as a turn of the task's app session, making the session
 * first when the task has none, as the Start route will (T15.07). Only with the fake SDK (`CC_FAKE_SDK=1`).
 */
function sendRoute(store: Promise<Store>, manager: Promise<ChatManager>): Route {
  return {
    method: 'POST',
    path: '/api/test/session-send',
    handler: async ({ res, body }) => {
      const { taskId, text } = (body ?? {}) as { taskId?: unknown; text?: unknown }
      if (typeof taskId !== 'string' || typeof text !== 'string' || !text.trim() || text.length > TEXT_MAX) return send(res, 400, { error: 'Give a taskId and a text of up to 20,000 characters.' })
      const data = await store
      const task = data.get().tasks.find((t) => t.id === taskId)
      const project = data.get().projects.find((p) => p.id === task?.projectId)
      if (!task || !project) return send(res, 404, { error: 'That task has no project here.' })
      let sessionId = task.session?.kind === 'app' ? task.session.appSessionId : undefined
      if (!sessionId) {
        const folder = await resolveFolder(project.folder)
        if (!folder.ok) return send(res, 400, { error: 'The project folder is missing.' })
        const now = Date.now()
        sessionId = data.apply((draft) => {
          createSession(draft, { owner: { kind: 'task', taskId }, cwd: folder.path, title: task.title, permissionMode: 'default' }, {}, now)
          const created = draft.sessions.at(-1)!
          const linked = draft.tasks.find((t) => t.id === taskId)!
          linked.session = { kind: 'app', folder: folder.path, prompt: text, startedAt: now, appSessionId: created.id }
          return created.id
        })
      }
      const sent = await (await manager).send(sessionId, text)
      return sent.ok ? send(res, 200, { ok: true, sessionId }) : send(res, sent.status, { error: sent.error })
    },
  }
}
