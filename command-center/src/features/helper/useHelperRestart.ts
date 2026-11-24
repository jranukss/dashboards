import { useCallback, useState } from 'react'
import { fetchHost } from '../../data/api.ts'
import { toast } from '../toasts/useToast.ts'
import { helperBridge } from './bridge.ts'

/** What a restart would stop, read from the helper when the button is pressed. */
export interface Stops {
  active: number
  waiting: number
}

/**
 * Stop background helper and Restart now (T20.03): asks main to restart the helper. When sessions work or wait, `ask` first gives their
 * count so the confirm can say what stops; with none, it restarts at once. A restart that worked replaces the page, so only a failure comes back here.
 */
export function useHelperRestart() {
  const [confirming, setConfirming] = useState<Stops>()
  const [busy, setBusy] = useState(false)

  const restart = useCallback(async () => {
    const bridge = helperBridge()
    if (!bridge) return
    setBusy(true)
    const failed = await bridge.restart().catch((e: Error) => ({ ok: false as const, error: e.message }))
    setBusy(false)
    setConfirming(undefined)
    if (failed) toast({ tone: 'warning', text: `Couldn't restart the background helper: ${failed.error.replace(/\.$/, '')}.` })
  }, [])

  const ask = useCallback(async () => {
    // Asked again now: the count on the screen may be old, and a stop must name what it really stops.
    const info = await fetchHost().catch(() => undefined)
    if (info && info.activeSessions > 0) setConfirming({ active: info.activeSessions, waiting: info.waitingSessions ?? 0 })
    else await restart()
  }, [restart])

  return { ask, restart, confirming, cancel: () => setConfirming(undefined), busy }
}
