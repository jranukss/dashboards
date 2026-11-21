/**
 * Puts the chat session manager into the server (T15.06, T15.07): the lock, the owned-process registry and the manager
 * itself, built once the store is open, what it shows sent to the event stream, and the session routes. `createApp`
 * calls this in one place.
 */
import type { ChatItem, ChatPrompt } from '../../../shared/chat.ts'
import type { SessionEvent, SessionLive } from '../../../shared/live.ts'
import { claudeHome, hostEnv } from '../../host/paths.ts'
import type { ChatChange } from '../../http/sse.ts'
import type { Route } from '../../http/router.ts'
import { sessionRoutes } from '../../routes/sessions.ts'
import type { Store } from '../../store/store.ts'
import { createLiveMap } from '../live.ts'
import type { LiveMap } from '../live.ts'
import { createOwned } from '../owned.ts'
import { createSessionLock } from '../sessions/lock.ts'
import { createChatManager } from './manager.ts'
import type { ChatManager } from './manager.ts'

export interface SessionWiringDeps {
  store: Promise<Store>
  env?: NodeJS.ProcessEnv
  publishLive: (message: object) => void
  publishEvent: (event: SessionEvent) => void
  /** Sends what a chat session changed to the open tabs (batched there). */
  publishChat: (sessionId: string, change: ChatChange) => void
  /** The folder general conversations run in. */
  conversations: string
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
  /** Closes every open session so no `claude` outlives the server (CR15.06-01); resolves at once when the manager never started. */
  closeAll(): Promise<void>
  routes: Route[]
}

export function wireSessions({ store, env, publishLive, publishEvent, publishChat, conversations, log }: SessionWiringDeps): SessionWiring {
  const host = hostEnv(env)
  const live = createLiveMap(publishLive)
  let running: ChatManager | undefined
  const manager = store.then((opened) => {
    running = createChatManager({
      store: opened,
      lock: createSessionLock(),
      owned: createOwned({ store: opened, host, log }),
      live,
      host,
      publishEvent,
      onItem: (sessionId, item: ChatItem) => publishChat(sessionId, { items: [item] }),
      onLive: (sessionId, entry: SessionLive) => publishChat(sessionId, { live: entry }),
      onPrompts: (sessionId, prompts: ChatPrompt[]) => publishChat(sessionId, { prompts }),
      log,
    })
    return running
  })
  manager.catch(() => {}) // the store reported why; the routes answer 500 from it

  const routes = sessionRoutes({ store, manager, home: () => claudeHome(host).path, conversations })
  return { live, manager, manages: (id) => running?.isOpen(id) ?? false, held: () => running?.heldMessages() ?? 0, closeAll: () => running?.closeAll() ?? Promise.resolve(), routes }
}
