import { useEffect, useMemo, useState } from 'react'
import type { ClaudeSession } from '../../../shared/model.ts'
import { fetchModels, patchSession } from '../../data/sessions.ts'
import type { PermissionMode } from '../../ds/organisms/Composer'
import { toast } from '../toasts/useToast.ts'

export type Model = { value: string; label: string; desc?: string }

/** The first row: no `model` is passed, so Claude Code picks (Q-058). Its value is empty because a model name never is. */
export const DEFAULT_MODEL: Model = { value: '', label: "Claude Code's default", desc: 'The model Claude Code uses when you open it yourself.' }
/** What the menu offers while the session has no process to ask. */
export const ALIASES: Model[] = [
  { value: 'opus', label: 'Opus', desc: 'The most capable model, for complex work.' },
  { value: 'sonnet', label: 'Sonnet', desc: 'Fast and capable, for everyday work.' },
  { value: 'haiku', label: 'Haiku', desc: 'The fastest model, for quick answers.' },
]

/** A change that shows before the server confirms it, for as long as the record still holds the value it was sent against. */
interface Pending<T> {
  value: T
  base: T
}
const shown = <T>(pending: Pending<T> | undefined, saved: T): T => (pending && pending.base === saved ? pending.value : saved)

/**
 * What the Composer's mode and model pills need for one session (T16.06): the values, the model list, and the two handlers.
 * A pick shows at once and goes to `PATCH /api/sessions/:id`; when the server or the CLI refuses it the pill goes back and a toast
 * says why. The server tells the open process without interrupting the turn.
 */
export function useSessionControls(sessionId: string, session: ClaudeSession | undefined) {
  const [mode, setMode] = useState<Pending<PermissionMode>>()
  const [model, setModel] = useState<Pending<string>>()
  const [offered, setOffered] = useState<Model[]>([])
  const ready = session !== undefined
  const state = session?.state

  // The open process knows its models; a closed session has none to list, so the aliases stand in. Asked again when the session opens or closes.
  useEffect(() => {
    if (!ready) return
    let current = true
    void fetchModels(sessionId).then((answer) => {
      if (current && answer.ok) setOffered(answer.models.filter((m) => m.value !== 'default'))
    })
    return () => {
      current = false
    }
  }, [sessionId, ready, state])

  const savedMode = session?.permissionMode
  const savedModel = session?.model ?? ''
  const modelNow = shown(model, savedModel)
  const models = useMemo(() => {
    const rows = [DEFAULT_MODEL, ...(offered.length ? offered : ALIASES)]
    // A model the list does not name (chosen in another place) stays selectable under its own name.
    return rows.some((m) => m.value === modelNow) ? rows : [...rows, { value: modelNow, label: modelNow }]
  }, [offered, modelNow])

  const refused = (what: string, answer: { error: string; reason?: string }) => toast({ tone: 'warning', text: `Couldn't change the ${what}: ${answer.reason ?? answer.error}` })

  const changeMode = async (next: PermissionMode) => {
    if (savedMode === undefined || next === shown(mode, savedMode)) return
    setMode({ value: next, base: savedMode })
    const answer = await patchSession(sessionId, { permissionMode: next })
    if (answer.ok) return
    setMode((now) => (now?.value === next ? undefined : now))
    refused('mode', answer)
  }
  const changeModel = async (next: string) => {
    if (!ready || next === modelNow) return
    setModel({ value: next, base: savedModel })
    const answer = await patchSession(sessionId, { model: next || null })
    if (answer.ok) return
    setModel((now) => (now?.value === next ? undefined : now))
    refused('model', answer)
  }

  return {
    mode: savedMode === undefined ? undefined : shown(mode, savedMode),
    onModeChange: ready ? (next: PermissionMode) => void changeMode(next) : undefined,
    model: ready ? modelNow : undefined,
    models: ready ? models : undefined,
    onModelChange: ready ? (next: string) => void changeModel(next) : undefined,
  }
}
