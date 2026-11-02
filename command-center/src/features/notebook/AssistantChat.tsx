import { useRef, useState } from 'react'
import type { Notebook } from '../../../shared/model.ts'
import { sendToAssistant, undoFiledNote } from '../../data/api.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { ChatPanel, type ChatPanelMessage } from '../../ds/organisms/ChatPanel'
import { toast } from '../toasts/useToast.ts'

const DESCRIPTION = 'Tell it what happened, in your own words. It files each note under the right client, fixes the wording, and asks when something is missing.'
const PLACEHOLDER = 'What happened? e.g. initech pushed the kickoff to nov'

/** HH:MM on the 24-hour clock, in the computer's time zone. */
const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })

/**
 * A message Juan sent that the stored chat does not show yet; `retry` is a failed message sent again, `failedMark` the failed
 * message as stored when he pressed Try again and `posted` that the server took the retry.
 */
interface Pending {
  text: string
  base: number
  retry: boolean
  failedMark?: unknown
  posted?: boolean
}

/**
 * The Weekly sync Assistant (flows/file-weekly-note.md): this week's session only, with a receipt and Undo for each note it filed.
 * Juan's message shows at once; the reply, the notes and a failed mark arrive as store changes. Send is disabled while the server is unreachable.
 */
export function AssistantChat({ notebook, due }: { notebook: Notebook | undefined; due: string }) {
  const canSave = useCanSave()
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState<Pending>()
  const root = useRef<HTMLDivElement>(null)
  const chat = notebook?.chat?.cycle === due ? notebook.chat : undefined
  const stored = chat?.messages
  const count = stored?.length ?? 0
  const last = stored?.at(-1)

  // The stored chat caught up with the message (or the week changed under it): drop the local copy.
  // A retry that failed again shows as a new failed message, also when the not-failed state in between was never seen.
  const retried = pending?.retry && last?.from === 'you' && (!last.failed || (pending.posted && last !== pending.failedMark))
  if (pending && (pending.retry ? retried : count !== pending.base)) setPending(undefined)

  const messages = ((): ChatPanelMessage[] => {
    const entries = new Map(notebook?.entries.map((e) => [e.id, e]))
    const clients = new Map(notebook?.clients.map((c) => [c.id, c.name]))
    const out: ChatPanelMessage[] = []
    for (const m of stored ?? []) {
      const base = { from: m.from, time: clock(m.at) }
      if (m.from === 'you') {
        out.push({ ...base, text: m.text, failed: m.failed, onRetry: m.failed ? () => void send(m.text, true) : undefined })
        continue
      }
      // A note Juan deleted by hand has no receipt; one taken back with Undo keeps its receipt, marked undone.
      const receipts = (m.filed ?? []).flatMap((id) => {
        const undone = m.undone?.includes(id) ?? false
        const entry = entries.get(id)
        if (!entry) return undone ? [{ id, client: 'a client', text: 'note', undone }] : []
        return [{ id, client: clients.get(entry.clientId) ?? 'a client', text: entry.text, undone }]
      })
      if (receipts.length === 0) out.push({ ...base, text: m.text })
      receipts.forEach((r, i) => out.push({ ...(i === 0 ? { ...base, text: m.text } : { from: m.from, text: null }), filed: { client: r.client, text: r.text }, undone: r.undone, onUndo: () => void undo(r.id), undoDisabled: !canSave, undoTitle: CANNOT_SAVE_REASON }))
    }
    if (pending && !pending.retry) out.push({ from: 'you', text: pending.text })
    return out
  })()

  async function send(text: string, retry: boolean) {
    if (retry) keepFocus()
    setPending({ text, base: count, retry, failedMark: last })
    const result = await sendToAssistant(text)
    if (result.ok) return void setPending((p) => p && { ...p, posted: true })
    setPending(undefined)
    if (!retry) setDraft((now) => now || text)
    toast({ tone: 'warning', text: result.error })
  }

  /** The button Juan pressed goes away (Try again, Undo), so focus moves to the log, which is always there. */
  function keepFocus() {
    root.current?.querySelector<HTMLElement>('[role="log"]')?.focus()
  }

  async function undo(entryId: string) {
    if (!canSave) return
    keepFocus()
    const result = await undoFiledNote(entryId)
    if (!result.ok) toast({ tone: 'warning', text: result.error })
  }

  const busy = pending !== undefined || (last?.from === 'you' && !last.failed)

  return (
    <div ref={root}>
      <ChatPanel
        title="Assistant"
        description={DESCRIPTION}
        placeholder={PLACEHOLDER}
        inputId="cc-assistant"
        emptyText="Tell me what happened this week."
        messages={messages}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onSend={() => {
          const text = draft
          setDraft('')
          void send(text, false)
        }}
        busy={busy}
        sendDisabled={!canSave}
        sendTitle={CANNOT_SAVE_REASON}
      />
    </div>
  )
}
