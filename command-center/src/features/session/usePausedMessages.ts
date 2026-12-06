import { useEffect, useRef, useState, type RefObject } from 'react'
import type { ChatItem } from '../../../shared/chat.ts'
import { removeAllPaused, removeMessage, resumeSession, sendPausedMessage, type SessionCall } from '../../data/sessions.ts'
import { toast } from '../toasts/useToast.ts'
import { useMessageEdit } from './useMessageEdit.ts'
import { liftedLine, pausedLine, removedAllLine, sendFailedLine } from './pausedText.ts'

type Row = Extract<ChatItem, { kind: 'you' }>
type Lift = Extract<ChatItem, { kind: 'pauseLifted' }>

interface Options {
  sessionId: string
  /** The message box: where focus lands when no row is left. */
  inputId: string
  root: RefObject<HTMLElement | null>
  paused: readonly Row[]
  queued: readonly Row[]
  /** The history and the first read of the live state are in: what is there then is a snapshot, not an event. */
  loaded: boolean
  lift: Lift | undefined
  takeLift: () => void
  /** The project is archived: an open edit closes. */
  archived: boolean
  /** What the turn and the requests are now (the live state and the request ids): an announcement of ours ends when it changes, and the status region goes back to saying the turn's. */
  base: string
}

const ROW = '.cc-composer__qitem'
/** How long the focus plan of a Send or Remove waits for its row to leave. */
const PLAN_MS = 3000

/**
 * Paused messages on the session page (T16.16): the rows and their calls (Send, Remove, Resume, Remove all; Edit is `useMessageEdit`) with the press in flight
 * disabled, where focus goes when a row leaves or changes kind, and what the status region announces: C-CHAT-26 when the queue pauses,
 * C-CHAT-29 on a failed send, C-CHAT-34 when Juan's turn lifts the pause (not after Resume), C-CHAT-32 after Remove all. Nothing on the
 * first read, so nothing on reopen. Queued rows' Remove goes through here too: it moves focus the same way.
 */
export function usePausedMessages({ sessionId, inputId, root, paused, queued, loaded, lift, takeLift, archived, base }: Options) {
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set())
  const flight = useRef(new Set<string>())
  const [seen, setSeen] = useState<{ count: number | undefined; key: string; errors: Record<string, string> }>({ count: undefined, key: '', errors: {} })
  const [said, setSaid] = useState<{ text: string; base: string }>()

  const key = paused.map((row) => `${row.id}:${row.sendError ?? ''}`).join('|')
  if (loaded && (seen.count !== paused.length || seen.key !== key || lift)) {
    // Set while rendering, from the change itself, as `useTurnStatus` does.
    const known = seen.count !== undefined
    const parts: string[] = []
    if (known && seen.count === 0 && paused.length > 0) parts.push(pausedLine(paused.length))
    if (known) for (const row of paused) if (row.sendError && row.sendError !== seen.errors[row.id]) parts.push(sendFailedLine(row.sendError))
    if (lift) {
      if (known && lift.by !== 'resume') parts.push(liftedLine(lift.count))
      takeLift()
    }
    setSeen({ count: paused.length, key, errors: Object.fromEntries(paused.flatMap((row) => (row.sendError ? [[row.id, row.sendError]] : []))) })
    if (parts.length) setSaid({ text: parts.join(' '), base })
  }

  const rowIds = [...paused, ...queued].map((row) => row.id)
  const rowsNow = useRef({ ids: rowIds, base })
  const plan = useRef<{ gone: string; next: string | undefined; until: number }>(undefined)
  const held = useRef<{ id: string; paused: boolean }>(undefined)
  const rowFirst = (index: number) => root.current?.querySelectorAll<HTMLElement>(ROW)[index]?.querySelector<HTMLElement>('.cc-composer__acts > button')
  const focusBox = () => document.getElementById(inputId)?.focus()

  useEffect(() => {
    const el = root.current
    const track = (event: FocusEvent) => {
      const li = event.target instanceof Element ? event.target.closest(ROW) : null
      const id = li ? rowsNow.current.ids[Array.from(li.parentElement?.children ?? []).indexOf(li)] : undefined
      held.current = li && id !== undefined ? { id, paused: li.classList.contains('cc-composer__qitem--paused') } : undefined
    }
    el?.addEventListener('focusin', track)
    return () => el?.removeEventListener('focusin', track)
  }, [root])

  // After every render: a Send or Remove whose row has left moves focus to the next row's first button (else the box); a row that
  // had focus and turned Paused or Queued keeps it on its first button, which the new kind replaced.
  useEffect(() => {
    rowsNow.current = { ids: rowIds, base }
    const wanted = plan.current
    if (wanted && Date.now() > wanted.until) plan.current = undefined
    else if (wanted && !rowIds.includes(wanted.gone)) {
      plan.current = undefined
      const next = wanted.next === undefined ? undefined : rowFirst(rowIds.indexOf(wanted.next))
      if (next) next.focus()
      else focusBox()
    }
    const row = held.current
    if (row && (!document.activeElement || document.activeElement === document.body)) {
      const nowPaused = paused.some((p) => p.id === row.id) ? true : queued.some((q) => q.id === row.id) ? false : undefined
      if (nowPaused !== undefined && nowPaused !== row.paused) rowFirst(rowIds.indexOf(row.id))?.focus()
    }
  })

  const press = async (what: string, work: () => Promise<void>) => {
    if (flight.current.has(what)) return
    flight.current.add(what)
    setBusy(new Set(flight.current))
    try {
      await work()
    } finally {
      flight.current.delete(what)
      setBusy(new Set(flight.current))
    }
  }
  /** Only a call that never reached the server is said: a refusal of a send is the row's own C-CHAT-29, the stream shows it. */
  const unreached = (done: SessionCall<object>) => {
    if (!done.ok && (done.status === undefined || done.status >= 500)) toast({ tone: 'warning', text: done.error })
  }
  const leaves = (id: string) => {
    const all = [...paused, ...queued]
    const at = all.findIndex((row) => row.id === id)
    plan.current = { gone: id, next: all[at + 1]?.id ?? all[at - 1]?.id, until: Date.now() + PLAN_MS }
  }

  const onSendPaused = (id: string) =>
    void press(`row:${id}`, async () => {
      leaves(id)
      const sent = await sendPausedMessage(sessionId, id)
      if (!sent.ok) plan.current = undefined
      unreached(sent)
    })
  // 409: Claude took it (or it is gone) while the button was pressed; the stream shows the row where it is now.
  const onRemove = (id: string) =>
    void press(`row:${id}`, async () => {
      leaves(id)
      const removed = await removeMessage(sessionId, id)
      if (!removed.ok && removed.status !== 409) {
        plan.current = undefined
        toast({ tone: 'warning', text: removed.error })
      }
    })
  const onResume = () =>
    void press('resume', async () => {
      const sent = await resumeSession(sessionId)
      if (sent.ok) focusBox()
      unreached(sent)
    })
  const onRemoveAllPaused = () =>
    void press('removeAll', async () => {
      const removed = await removeAllPaused(sessionId)
      if (!removed.ok) return toast({ tone: 'warning', text: removed.error })
      if (removed.removed > 0) setSaid({ text: removedAllLine(removed.removed), base: rowsNow.current.base })
      focusBox()
    })

  const edit = useMessageEdit({
    sessionId,
    inputId,
    root,
    paused,
    queued,
    loaded,
    archived,
    press,
    busy,
    say: (text) => setSaid({ text, base: rowsNow.current.base }),
    leaves,
    dropPlan: () => void (plan.current = undefined),
    focusBox,
  })

  const rowOf = (row: Row) => ({ id: row.id, text: row.text, busy: busy.has(`row:${row.id}`) })
  return {
    paused: paused.map((row) => ({ ...rowOf(row), ...(row.sendError && { sendError: row.sendError }) })),
    queued: queued.map(rowOf),
    status: said && said.base === base ? said.text : '',
    onSendPaused,
    onRemovePaused: onRemove,
    onRemoveQueued: onRemove,
    onResume,
    onRemoveAllPaused,
    ...edit,
    pausedBusy: busy.has('resume') ? ('resume' as const) : busy.has('removeAll') ? ('removeAll' as const) : undefined,
  }
}
