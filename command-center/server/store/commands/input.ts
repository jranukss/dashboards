import { isKnownAccount } from '../../../shared/accounts.ts'
import type { Store } from '../../../shared/model.ts'
import { Refused } from './errors.ts'

/** A command's payload or `expect`, still unchecked. */
export type Input = Record<string, unknown>

/** What a command made that the reply names besides the changed records. */
export interface Applied {
  pendingDeleteId?: string
  /** For the hook points; runCommand calls them after the change is kept and leaves this out of the reply. */
  project?: { event: 'archive' | 'delete'; id: string }
  task?: { event: 'delete'; id: string }
}

/** A command: runs on the draft `store.apply` hands it. */
export type Handler = (draft: Store, payload: Input, expect: Input, now: number) => Applied | void

export const isText = (value: unknown): value is string => typeof value === 'string'

export const isInput = (value: unknown): value is Input => typeof value === 'object' && value !== null && !Array.isArray(value)

export const idOf = (payload: Input) => {
  if (!isText(payload.id) || !payload.id) throw new Refused('The command needs an id.')
  return payload.id
}

/** An account of Juan's or System default, or null (follow the default): the choice a project or the default takes. */
export function accountChoice(draft: Store, value: unknown): string | null {
  if (value === null) return null
  if (!isText(value) || !isKnownAccount(value, draft.settings)) throw new Refused("That account isn't one of yours.")
  return value
}

/** `payload.set`: a non-empty object naming the fields to change. */
export function setOf(payload: Input): Input {
  if (!isInput(payload.set) || !Object.keys(payload.set).length) throw new Refused('The change has nothing in it.')
  return payload.set
}
