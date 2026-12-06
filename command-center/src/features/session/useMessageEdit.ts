import { useEffect, useRef, useState, type ChangeEvent, type RefObject } from 'react'
import { editMessage, holdMessage, releaseHold } from '../../data/sessions.ts'
import { toast } from '../toasts/useToast.ts'
import { takenLine } from './pausedText.ts'
import { readEdit, writeEdit } from './drafts.ts'

type Row = { id: string; text: string }

interface Options {
  sessionId: string
  /** The message box's id: the edit box is `<it>-edit`. */
  inputId: string
  root: RefObject<HTMLElement | null>
  paused: readonly Row[]
  queued: readonly Row[]
  /** The rows are read: an open edit whose row is not there then is gone for good. */
  loaded: boolean
  archived: boolean
  /** A press on a row: its buttons stay off until it settles; the same press never runs twice. */
  press: (what: string, work: () => Promise<void>) => Promise<void>
  busy: ReadonlySet<string>
  /** Announces a sentence in the status region. */
  say: (text: string) => void
  /** Focus goes to the next row (else the box) when this row leaves, and the plan is dropped when the call failed. */
  leaves: (id: string) => void
  dropPlan: () => void
  focusBox: () => void
}

/** How often an open edit on a queued message renews its hold (the server lets it lapse after 2 minutes). */
export const RENEW_MS = 30_000
const NOTE_MS = 5000
const BACK_MS = 3000

/**
 * Editing one paused or queued message in place (T16.17). The open edit and its unsaved text live in a module map like the draft, so leaving
 * the page keeps them. While the row is queued the edit holds it (Claude does not take it) and renews the hold; the row changing kind while
 * open starts or stops that; leaving the page only stops renewing, and the server lets the hold lapse (Q-075 A).
 */
export function useMessageEdit({ sessionId, inputId, root, paused, queued, loaded, archived, press, busy, say, leaves, dropPlan, focusBox }: Options) {
  const [edit, setEdit] = useState(() => readEdit(sessionId))
  const [note, setNote] = useState<string>()
  const noteTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  /** The message this page holds now: set when Edit's own hold call succeeded, so the hold effect does not call again. */
  const holding = useRef<string>(undefined)
  const boxOpened = useRef(false)
  const backTo = useRef<{ id: string; until: number }>(undefined)

  const ids = [...paused, ...queued].map((row) => row.id)
  const kind = edit && (queued.some((row) => row.id === edit.id) ? 'queued' : paused.some((row) => row.id === edit.id) ? 'paused' : undefined)
  const open = edit && kind && !archived ? edit : undefined

  const close = () => {
    setEdit(undefined)
    writeEdit(sessionId, undefined)
  }
  // Archived, or the row was sent or removed (here after a Save, or elsewhere): the box closes and the old text stays in the row.
  // Set while rendering, from the change itself, as `usePausedMessages` does.
  if (edit && loaded && (archived || !kind)) close()

  useEffect(() => {
    if (!open || kind !== 'queued') {
      holding.current = undefined
      return
    }
    const hold = () => void holdMessage(sessionId, open.id)
    if (holding.current !== open.id) {
      holding.current = open.id
      hold()
    }
    const timer = setInterval(hold, RENEW_MS)
    return () => clearInterval(timer)
  }, [sessionId, open?.id, kind]) // oxlint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => clearTimeout(noteTimer.current), [])

  const editButton = (id: string) =>
    Array.from(root.current?.querySelectorAll('.cc-composer__qitem')[ids.indexOf(id)]?.querySelectorAll<HTMLButtonElement>('.cc-composer__acts > button') ?? []).find((button) => button.textContent === 'Edit')

  // After every render: the box that just opened takes focus with the cursor at the end; Save and Cancel give it back to the row's Edit.
  useEffect(() => {
    const box = open && boxOpened.current ? document.getElementById(`${inputId}-edit`) : null
    if (box instanceof HTMLTextAreaElement) {
      boxOpened.current = false
      box.focus()
      box.setSelectionRange(box.value.length, box.value.length)
    }
    const back = backTo.current
    if (!back) return
    if (Date.now() > back.until || !ids.includes(back.id)) backTo.current = undefined
    else {
      const button = editButton(back.id)
      if (button) {
        backTo.current = undefined
        button.focus()
      }
    }
  })

  const begin = (row: { id: string; text: string }) => {
    boxOpened.current = true
    const next = { id: row.id, text: row.text }
    setEdit(next)
    writeEdit(sessionId, next)
  }
  const tooLate = () => {
    say(takenLine)
    setNote(takenLine)
    clearTimeout(noteTimer.current)
    noteTimer.current = setTimeout(() => setNote(undefined), NOTE_MS)
    focusBox()
  }

  const onEdit = (id: string) => {
    const row = [...paused, ...queued].find((one) => one.id === id)
    if (!row || edit) return
    if (!queued.some((one) => one.id === id)) return begin(row)
    // A queued message is held before its box opens; Claude may have taken it by then.
    void press(`row:${id}`, async () => {
      const held = await holdMessage(sessionId, id)
      if (held.ok) {
        holding.current = id
        begin(row)
      } else if (held.code === 'taken') tooLate()
      else if (held.status === undefined || held.status >= 500) toast({ tone: 'warning', text: held.error })
    })
  }
  const onEditChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    if (!edit) return
    const next = { id: edit.id, text: event.target.value }
    setEdit(next)
    writeEdit(sessionId, next)
  }
  // The server saves the text, lets go of the hold and, when the message is next and Claude is idle, sends it: the row then leaves.
  const onEditSave = () => {
    if (!open) return
    const { id, text } = open
    void press('save', async () => {
      leaves(id)
      const saved = await editMessage(sessionId, id, text.trim())
      if (saved.ok) {
        backTo.current = { id, until: Date.now() + BACK_MS }
        close()
      } else if (saved.status === 409) close()
      else {
        dropPlan()
        toast({ tone: 'warning', text: saved.error })
      }
    })
  }
  const onEditCancel = () => {
    if (!open || busy.has('save')) return
    if (kind === 'queued') void releaseHold(sessionId, open.id)
    backTo.current = { id: open.id, until: Date.now() + BACK_MS }
    close()
  }

  return {
    editing: open && { id: open.id, text: open.text, busy: busy.has('save') },
    note,
    onEdit,
    onEditChange,
    onEditSave,
    onEditCancel,
  }
}
