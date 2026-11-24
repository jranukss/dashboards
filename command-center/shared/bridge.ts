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
}

export interface CcBridge {
  version: string
  platform: string
  helper: HelperBridge
}

export const HELPER_CHANNELS = {
  restart: 'cc:helper:restart',
  update: 'cc:helper:update',
  updated: 'cc:helper:updated',
  restarted: 'cc:helper:restarted',
} as const
