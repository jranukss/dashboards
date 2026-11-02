import { useEffect, useState } from 'react'

/** How long a dot keeps its pulse class: three 1.6 s pulses fit inside it (Q-048). */
export const PULSE_MS = 5_000

export interface LiveChangeReading {
  /** 'none' while nothing is live; a dot shows for any other state. */
  state: string
  /** The state was already going on when it was first heard (told on connect): adopt it without a pulse. */
  seeded?: boolean
}

interface Tracked {
  scope: string
  states: Readonly<Record<string, string>>
  /** The number of changes seen so far; a pulse remembers the one that began it. */
  seq: number
  pulses: Readonly<Record<string, number>>
}

const EMPTY: ReadonlySet<string> = new Set()

/**
 * Which keys (task ids) should pulse: those whose state changed to a live one while this was mounted. Never on the
 * first render, for a state that was already there, or after `scope` changes (another page). `readings` is
 * undefined while the data is not loaded yet; what arrives with it is the baseline, not a change (Q-048, Q-051).
 * A key stays in the set for `PULSE_MS`, so a card that remounts soon after the change still pulses and a later
 * one does not.
 */
export function useLiveChange(scope: string, readings: Readonly<Record<string, LiveChangeReading>> | undefined): ReadonlySet<string> {
  const [tracked, setTracked] = useState<Tracked | null>(null)

  // Compared while rendering (React's way to derive state from props): the set of pulsing keys is ready in the same render.
  if (!readings) {
    if (tracked) setTracked(null)
  } else if (tracked?.scope !== scope) {
    setTracked({ scope, states: Object.fromEntries(Object.entries(readings).map(([key, { state }]) => [key, state])), seq: 0, pulses: {} })
  } else {
    const changed = Object.entries(readings).filter(([key, { state }]) => tracked.states[key] !== state)
    if (changed.length) {
      const seq = tracked.seq + 1
      const pulses = { ...tracked.pulses }
      for (const [key, { state, seeded }] of changed) {
        if (tracked.states[key] !== undefined && state !== 'none' && !seeded) pulses[key] = seq
      }
      setTracked({ scope, states: { ...tracked.states, ...Object.fromEntries(changed.map(([key, { state }]) => [key, state])) }, seq, pulses })
    }
  }

  const pulses = tracked?.scope === scope ? tracked.pulses : undefined
  useEffect(() => {
    const latest = Math.max(0, ...Object.values(pulses ?? {}))
    if (!latest) return
    const timer = setTimeout(() => {
      setTracked((now) => (now ? { ...now, pulses: Object.fromEntries(Object.entries(now.pulses).filter(([, began]) => began > latest)) } : now))
    }, PULSE_MS)
    return () => clearTimeout(timer)
  }, [pulses])

  return pulses && Object.keys(pulses).length ? new Set(Object.keys(pulses)) : EMPTY
}
