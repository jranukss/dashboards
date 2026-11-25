import { useEffect, useRef, useState } from 'react'
import { patchSession } from '../../data/sessions.ts'

/** Why a refused rename reads as a sentence after "Couldn't save:" (C-ERR style: no capital, no final stop). */
const reasonOf = (status: number | undefined, error: string) => (status === 409 ? 'the title was changed in another window' : error.replace(/\.$/, '').replace(/^./, (c) => c.toLowerCase()))

/**
 * Editing a session's title in its header (T16.13): the pen opens the field, blur or Enter saves, Escape and an empty field put the old title
 * back. A refusal keeps the field open with what was typed and says why; saving again works, because the rename then starts from the title
 * the other window left (a task session's rename renames its task on the server). The field closes only on a save.
 */
export function useSessionRename(sessionId: string, title: string | undefined) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string>()
  // The title the field opened on, which the server compares; after a 409 the next save is made against the title stored by then (the other window's), so it goes through.
  const from = useRef('')
  const conflicted = useRef(false)
  const open = useRef(false)
  const saving = useRef(false)
  const latest = useRef(title)
  useEffect(() => {
    latest.current = title
  }, [title])
  // Enter saves with the keyboard still in the header: focus goes back to the pen, as after Escape.
  const refocus = useRef(false)

  useEffect(() => {
    if (!refocus.current || editing) return
    refocus.current = false
    document.querySelector<HTMLElement>('.cc-shead__titlerow button')?.focus()
  }, [editing])

  const close = () => {
    open.current = false
    setEditing(false)
    setError(undefined)
  }

  const start = () => {
    from.current = title ?? ''
    conflicted.current = false
    open.current = true
    setDraft(title ?? '')
    setError(undefined)
    setEditing(true)
  }

  const commit = async (keyboard = false) => {
    if (!open.current || saving.current) return
    const next = draft.trim()
    const expectTitle = conflicted.current ? (latest.current ?? from.current) : from.current
    if (!next || next === expectTitle) return close()
    saving.current = true
    const answer = await patchSession(sessionId, { title: next, expectTitle })
    saving.current = false
    if (answer.ok) {
      refocus.current = keyboard
      close()
      return
    }
    conflicted.current = answer.status === 409
    setError(`Couldn't save: ${reasonOf(answer.status, answer.error)}. Your change is still here; try again.`)
  }

  const cancel = () => close()

  return { editing, draft, error, setDraft, start, commit: () => void commit(), commitByKey: () => void commit(true), cancel }
}
