/** Settings and meta commands (architecture §4.1). A settings patch compares only the fields it changes, like a task patch. */
import type { Settings } from '../../../shared/model.ts'
import { Conflict, Refused } from './errors.ts'
import { isInput, isText, setOf } from './input.ts'
import type { Handler } from './input.ts'

const CHOICES = {
  openIn: ['desktop', 'terminal'],
  terminal: ['wt', 'cmd'],
  assistantModel: ['opus', 'sonnet', 'haiku'],
  theme: ['system', 'light', 'dark'],
  notifications: ['on', 'off'],
} satisfies Record<keyof Settings, readonly string[]>

export const patchSettings: Handler = (draft, payload, expect) => {
  const changes = setOf(payload)
  const fields = Object.keys(changes)
  if (fields.some((f) => !Object.hasOwn(CHOICES, f))) throw new Refused("That setting can't be changed.")
  if (!isInput(expect) || fields.some((f) => !Object.hasOwn(expect, f))) throw new Refused("The change didn't say what it expected to find.")
  const current: Record<string, unknown> = { ...draft.settings }
  if (fields.some((f) => (expect[f] ?? null) !== (current[f] ?? null))) throw new Conflict([], { fields: { settings: draft.settings } })
  for (const field of fields) {
    const value = changes[field]
    if (!isText(value) || !CHOICES[field as keyof Settings].includes(value)) throw new Refused(`That isn't a choice for ${field}.`)
  }
  Object.assign(draft.settings, changes)
}

/** The first-run hooks banner was closed for good. */
export const closeHooksNotice: Handler = (draft) => {
  draft.meta.hooksNoticeClosed = true
}

/** The project Add task offers first; `null` forgets it. */
export const setLastProject: Handler = (draft, payload) => {
  const id = payload.projectId
  if (id === null) {
    delete draft.meta.lastProjectId
    return
  }
  if (!isText(id) || !draft.projects.some((p) => p.id === id)) throw new Refused('That project no longer exists.')
  draft.meta.lastProjectId = id
}
