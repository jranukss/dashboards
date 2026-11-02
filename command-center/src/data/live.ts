/**
 * What Claude is doing in each followed session, as this tab last heard (`live` messages, architecture §3). Never
 * stored. Entries that came with the connection (`snapshot`) are marked `seeded`: they were already going on, so
 * nothing pulses for them (Q-051).
 */
import { useSyncExternalStore } from 'react'
import type { LiveEntry } from '../../shared/live.ts'
import { cache } from './cache.ts'

export interface LiveReading {
  entry: LiveEntry
  /** Told on connect, not seen changing. */
  seeded: boolean
}

type Readings = ReadonlyMap<string, LiveReading>

const STATES = ['working', 'waiting', 'finished']
const listeners = new Set<() => void>()
let readings: Readings = new Map()

const set = (next: Readings) => {
  readings = next
  listeners.forEach((listener) => listener())
}

cache.onLive((message) => {
  const { taskId, state, snapshot, ...rest } = message
  if (typeof taskId !== 'string') return
  const next = new Map(readings)
  if (state === 'none') next.delete(taskId)
  else if (typeof state === 'string' && STATES.includes(state)) next.set(taskId, { entry: { state, ...rest } as LiveEntry, seeded: snapshot === true })
  else return
  set(next)
})

// A lost stream says nothing about what happened meanwhile: forget it all; the new connection tells what is going on.
cache.subscribe(() => {
  if (cache.connection() === 'unreachable' && readings.size) set(new Map())
})

/** Forgets every reading. For tests. */
export const resetLive = () => set(new Map())

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** The live entry of every followed task, by task id. */
export const useLiveReadings = (): Readings => useSyncExternalStore(subscribe, () => readings)
