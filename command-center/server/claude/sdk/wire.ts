/**
 * Puts the session managers into the server (T15.06, T15.07, T17.01): the lock and the owned-process registry that the
 * chat and the terminal managers share, the managers themselves, built once the store is open, what the chat shows sent
 * to the event stream, the switch between chat and terminal (T17.04), the session routes and the terminal's upgrade route. `createApp` calls this in one place.
 */
import type { ChatItem, ChatPrompt } from '../../../shared/chat.ts'
import type { SessionEvent, SessionLive } from '../../../shared/live.ts'
import { hostEnv } from '../../host/paths.ts'
import type { ChatChange } from '../../http/sse.ts'
import type { Route } from '../../http/router.ts'
import type { UpgradeRoute } from '../../http/wsGuard.ts'
import { sessionRoutes } from '../../routes/sessions.ts'
import type { SessionRoutesDeps } from '../../routes/sessions.ts'
import { TERMINAL_PATH, terminalRoute } from '../../routes/terminal.ts'
import type { ViewGate } from '../../routes/terminal.ts'
import type { Store } from '../../store/store.ts'
import { claudeHomes } from '../accounts/homes.ts'
import { createLiveMap } from '../live.ts'
import type { LiveMap } from '../live.ts'
import { createOwned } from '../owned.ts'
import { createPtyManager } from '../pty/manager.ts'
import type { PtyManager } from '../pty/manager.ts'
import { createTerminalStatus } from '../pty/status.ts'
import type { TerminalStatus } from '../pty/status.ts'
import type { HookPayload } from '../hooks/events.ts'
import { createSessionLock } from '../sessions/lock.ts'
import { createSwitcher } from '../sessions/switch.ts'
import { chatIdleMsFromEnv, createChatManager } from './manager.ts'
import type { ChatManager } from './manager.ts'

export interface SessionWiringDeps {
  store: Promise<Store>
  env?: NodeJS.ProcessEnv
  /** The data folder: where each account's Claude home is (R-ACC-2). */
  dataDir: string
  publishLive: (message: object) => void
  publishEvent: (event: SessionEvent) => void
  /** Sends what a chat session changed to the open tabs (batched there). */
  publishChat: (sessionId: string, change: ChatChange) => void
  /** The folder general conversations run in. */
  conversations: string
  /** The open event stream a request's `x-cc-conn` header names, if any (a session delete belongs to that tab). */
  connectionOf?: SessionRoutesDeps['connectionOf']
  /** Whether Command Center's hooks are installed, which decides if an open terminal's transcript is polled. */
  hooksInstalled?: () => boolean
  log: (message: string) => void
}

export interface SessionWiring {
  /** Live details of the tasks whose sessions run in the app. */
  live: LiveMap
  manager: Promise<ChatManager>
  /** Whether the manager runs this app session now; the follower leaves its task alone meanwhile. */
  manages(appSessionId: string): boolean
  /** Paused messages held and prompts pending now: the helper does not idle out while there are any. */
  held(): number
  /** Closes every open session and terminal so no `claude` outlives the server (CR15.06-01); resolves at once when the managers never started. */
  closeAll(): Promise<void>
  routes: Route[]
  /** The terminal manager, for the helper's WebSocket. */
  terminals: Promise<PtyManager>
  /** A hook event, for the status of the sessions open in a terminal (T17.03); resolves when it is handled. */
  hook(payload: HookPayload): Promise<void>
  /** The WebSocket routes the helper serves, by path (`guardUpgrades`). */
  upgrades: Record<string, UpgradeRoute>
}

export function wireSessions({ store, env, dataDir, publishLive, publishEvent, publishChat, conversations, connectionOf, hooksInstalled = () => false, log }: SessionWiringDeps): SessionWiring {
  const host = hostEnv(env)
  const live = createLiveMap(publishLive)
  let running: ChatManager | undefined
  let terminalsRunning: PtyManager | undefined
  // Where a session's transcript can be: System default's home and each account's, as the settings list them now (T21.04).
  let current: Store | undefined
  const homes = () => claudeHomes(host, dataDir, current?.get().settings ?? {})
  // One lock and one owned registry for both managers: a session is open in the chat or in a terminal, never both.
  const shared = store.then((opened) => ((current = opened), { store: opened, lock: createSessionLock(), owned: createOwned({ store: opened, host, log }) }))
  const manager = shared.then((deps) => {
    running = createChatManager({
      ...deps,
      live,
      host,
      dataDir,
      publishEvent,
      onItem: (sessionId, item: ChatItem) => publishChat(sessionId, { items: [item] }),
      onLive: (sessionId, entry: SessionLive) => publishChat(sessionId, { live: entry }),
      onPrompts: (sessionId, prompts: ChatPrompt[]) => publishChat(sessionId, { prompts }),
      idleMs: chatIdleMsFromEnv(env),
      log,
    })
    return running
  })
  const terminalStatus = shared.then((deps) =>
    createTerminalStatus({ store: deps.store, live, homes, terminals: () => terminalsRunning, hooksInstalled, publishEvent, log }),
  )
  const terminals = Promise.all([shared, terminalStatus]).then(([deps, status]) => (terminalsRunning = createPtyManager({ ...deps, host, dataDir, log, onStarted: status.started, onEnded: status.ended })))
  terminalStatus.catch(() => {}) // the store reported why
  terminals.catch(() => {}) // the store reported why; the upgrade is refused from it
  manager.catch(() => {}) // the store reported why; the routes answer 500 from it

  const switcher = Promise.all([shared, manager, terminals]).then(([deps, chat, ptys]) => createSwitcher({ store: deps.store, lock: deps.lock, chat, terminals: ptys, host, log }))
  switcher.catch(() => {}) // the store reported why; the route answers 500 from it

  const viewGate = Promise.all([shared, switcher]).then(([{ store: opened }, switching]): ViewGate => ({ viewOf: (id) => opened.get().sessions.find((s) => s.id === id)?.view, settled: (id) => switching.settled(id) }))
  viewGate.catch(() => {}) // the store reported why; the upgrade is refused from it

  const routes = sessionRoutes({ store, manager, switcher, homes, conversations, connectionOf })
  const closeAll = () => Promise.all([running?.closeAll(), terminalsRunning?.closeAll()]).then(async () => (await terminalStatus.catch((): TerminalStatus | undefined => undefined))?.stop())
  return { live, manager, manages: (id) => running?.isOpen(id) ?? false, held: () => (running?.heldMessages() ?? 0) + (running?.pendingPrompts() ?? 0), closeAll, routes, terminals, hook: async (payload) => (await terminalStatus.catch((): TerminalStatus | undefined => undefined))?.hook(payload), upgrades: { [TERMINAL_PATH]: terminalRoute(terminals, viewGate) } }
}
