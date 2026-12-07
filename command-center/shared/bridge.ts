/**
 * `window.cc`, what the preload gives the page (plan/v2/architecture.md 2.3): the helper cannot restart itself, so the page asks
 * the app's main process to (T20.03). The channel names are shared by the preload and main.
 */

/** The update flag: an old helper was kept because it is busy (C-HLP-16). `sessions` is what it works or waits on. */
export interface HelperUpdate {
  pending: boolean
  sessions: number
}

export interface HelperBridge {
  /**
   * Stops the helper and every Claude session in it and starts a new one (Stop background helper, Restart now). On success the
   * window loads on the new helper, so the page is replaced before this settles; it settles with the reason when that failed.
   */
  restart(): Promise<{ ok: false; error: string } | undefined>
  /** The update flag now. */
  update(): Promise<HelperUpdate>
  /** Calls `listener` when the flag changes. Returns the function that stops listening. */
  onUpdate(listener: (update: HelperUpdate) => void): () => void
  /** Set once by a restart the page asked for, for the page that loads after it: how many sessions were working or waiting (C-HLP-9). Null when there is nothing to tell. Asking clears it. */
  takeRestarted(): Promise<{ stopped: number } | null>
  /**
   * Quit and stop Claude (T20.06): main stops the helper and every Claude process, then quits the app. On success the app is gone before this settles. A failure is
   * not an answer here: main sends `quit-and-stop-failed` through `onCommand`, so the dialog that is open shows it.
   */
  quitAndStop(): Promise<void>
  /** The confirm was cancelled: main resumes its normal rules (a helper it stopped for a failed attempt is started again). */
  cancelQuitAndStop(): Promise<void>
}

/** What main asks the open window to do (T20.06): `confirm-quit-and-stop` opens the Quit and stop Claude confirm (from the tray or the app menu), `quit-and-stop-failed` says something would not stop (C-HLP-29).
 * `open-session` (T20.10, a clicked OS notification) shows a session's page, on its oldest card with `focus: 'card'`. */
export type AppCommand = 'confirm-quit-and-stop' | 'quit-and-stop-failed' | { type: 'open-session'; sessionId: string; focus?: 'card' }

/** Which whole-window helper page shows (T20.05): the helper could not start (C-HLP-12), it keeps stopping (C-HLP-13), or its state could not be told (C-HLP-14). */
export type StartupState = 'cant-start' | 'keeps-stopping' | 'cant-tell'

/** What the startup page shows besides its state (which is in its URL): the reason in words and where the helper's log is. Never in the URL. */
export interface StartupInfo {
  reason: string
  logPath: string
}

/** Try again: the app loaded (the page is replaced before this settles), or the new reason and the state it belongs to. */
export type StartupRetry = { ok: true } | { ok: false; state: StartupState; reason: string }

/** `window.cc.startup`: only the startup page has it (the preload checks that it is a file page, and main checks the sender again). */
export interface StartupBridge {
  info(): Promise<StartupInfo>
  retry(): Promise<StartupRetry>
  /** Writes the log path to the clipboard. */
  copyLogPath(): Promise<{ ok: true }>
}

/** The native folder dialog's answer (T14.05): the chosen path, or `cancelled`. */
export type PickFolderAnswer = { path: string } | { cancelled: true }

export interface CcBridge {
  version: string
  platform: string
  /** Opens the native folder dialog (Browse). Rejects when the dialog could not open. */
  pickFolder(): Promise<PickFolderAnswer>
  /** Brings the window forward, restoring it when minimised: what a click on a Claude notification needs (T14.05). */
  focusWindow(): Promise<void>
  helper: HelperBridge
  startup?: StartupBridge
  /** Calls `listener` for each command main sends, including those sent before it was set. Returns the function that stops listening. */
  onCommand(listener: (command: AppCommand) => void): () => void
}

export const HELPER_CHANNELS = {
  restart: 'cc:helper:restart',
  update: 'cc:helper:update',
  updated: 'cc:helper:updated',
  restarted: 'cc:helper:restarted',
  quitAndStop: 'cc:helper:quit-and-stop',
  cancelQuitAndStop: 'cc:helper:cancel-quit-and-stop',
  command: 'cc:command',
} as const

export const WINDOW_CHANNELS = {
  pickFolder: 'cc:pick-folder',
  focusWindow: 'cc:focus-window',
} as const

export const STARTUP_CHANNELS = {
  info: 'cc:startup-info',
  retry: 'cc:startup-retry',
  copyLogPath: 'cc:startup-copy-log-path',
} as const
