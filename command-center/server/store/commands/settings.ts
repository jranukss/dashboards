/** Settings and meta commands (architecture §4.1). A settings patch compares only the fields it changes, like a task patch. */
import { SYSTEM_ACCOUNT } from '../../../shared/accounts.ts'
import type { Settings } from '../../../shared/model.ts'
import { Conflict, Refused } from './errors.ts'
import { accountChoice, isInput, isText, setOf } from './input.ts'
import type { Handler } from './input.ts'

const CHOICES = {
  assistantModel: ['opus', 'sonnet', 'haiku'],
  theme: ['system', 'light', 'dark'],
  notifications: ['on', 'off'],
} satisfies Record<Exclude<keyof Settings, 'claudeAccounts' | 'defaultAccountId'>, readonly string[]>

export const patchSettings: Handler = (draft, payload, expect) => {
  const changes = setOf(payload)
  const fields = Object.keys(changes)
  if (fields.some((f) => !Object.hasOwn(CHOICES, f))) throw new Refused("That setting can't be changed.")
  if (!isInput(expect) || fields.some((f) => !Object.hasOwn(expect, f))) throw new Refused("The change didn't say what it expected to find.")
  const current: Record<string, unknown> = { ...draft.settings }
  if (fields.some((f) => (expect[f] ?? null) !== (current[f] ?? null))) throw new Conflict([], { fields: { settings: draft.settings } })
  for (const field of fields) {
    const value = changes[field]
    if (!isText(value) || !CHOICES[field as keyof typeof CHOICES].includes(value)) throw new Refused(`That isn't a choice for ${field}.`)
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

/** R-ACC-3: the account for projects without one and for general conversations; `null`, and System default itself, mean System default. */
export const setDefaultAccount: Handler = (draft, payload) => {
  const accountId = accountChoice(draft, payload.accountId)
  if (accountId === null || accountId === SYSTEM_ACCOUNT) delete draft.settings.defaultAccountId
  else draft.settings.defaultAccountId = accountId
}
