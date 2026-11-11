import { useEffect, useRef, useState } from 'react'
import type { Task, TaskChat } from '../../../shared/model.ts'
import { fetchConversation, openConversation, sendToConversation } from '../../data/api.ts'
import { useFields } from '../../data/cache.ts'
import { useLiveReadings } from '../../data/live.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { useSaveGate } from '../../data/useSaveGate.ts'
import { Button } from '../../ds/atoms/Button'
import { ChatPanel, type ChatPanelMessage } from '../../ds/organisms/ChatPanel'
import { toast } from '../toasts/useToast.ts'

const TRANSCRIPT_GONE = "Can't continue this conversation: its transcript is gone."
const INPUT_ID = 'cc-task-chat'
const COPY_CAPTION_ID = 'cc-task-chat-copy'

/** HH:MM on the 24-hour clock, in the computer's time zone. */
const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })

/** The title and details as the first message Juan can edit before sending. */
const firstMessage = (task: Task) => (task.details.trim() ? `${task.title}\n\n${task.details.trim()}` : task.title)

/**
 * The conversation with Claude about a task (flows/general-task-conversation.md): a general task's, or one that moved into a
 * project and kept it (TQ-004 A). The saved messages come from the store; the transcript adds what was said in a terminal.
 * A message shows at once (the server saves it before it answers), "Claude is replying…" shows while the live entry says so,
 * and the composer keeps what Juan types meanwhile without sending it.
 */
export function TaskConversation({ task, readOnly, atConversation }: { task: Task; readOnly: boolean; atConversation: boolean }) {
  const canSave = useCanSave()
  const gate = useSaveGate()
  const openIn = useFields().settings?.openIn ?? 'desktop'
  const replying = useLiveReadings().get(task.id)?.entry.replying === true
  const [draft, setDraft] = useState('')
  const [talking, setTalking] = useState(false)
  const [sending, setSending] = useState(false)
  const [rebuilt, setRebuilt] = useState<{ messages: TaskChat['messages']; transcriptMissing: boolean }>()
  const root = useRef<HTMLDivElement>(null)
  /** Talk to Claude about this was pressed: its button is gone, so the composer it filled takes focus. */
  const focusComposer = useRef(false)
  const chat = task.chat
  const started = chat !== undefined

  // The transcript, read again whenever the task changes (a message, a reply or a failed mark was saved).
  useEffect(() => {
    if (!chat) return
    let current = true
    void fetchConversation(task.id).then((result) => current && setRebuilt(result))
    return () => void (current = false)
  }, [task.id, task.rev, chat])

  // Open conversation and the reply toast land on the conversation: scrolled into view, focus on its log.
  useEffect(() => {
    if (!atConversation) return
    const log = root.current?.querySelector<HTMLElement>('[role="log"]')
    log?.scrollIntoView({ block: 'center' })
    log?.focus({ preventScroll: true })
  }, [atConversation, started])

  useEffect(() => {
    if (!talking || !focusComposer.current) return
    focusComposer.current = false
    root.current?.querySelector<HTMLElement>('textarea')?.focus()
  }, [talking])

  if (!chat && !talking) {
    return (
      <section className="flex flex-col items-start gap-2 rounded-md border border-dashed border-line-control px-4 py-3" aria-label="Claude">
        <p className="caption text-muted">Talk this through with Claude. The conversation is saved with the task.</p>
        <Button variant="primary" icon="chat" disabled={canSave && readOnly} {...gate} onClick={() => {
            focusComposer.current = true
            setDraft(firstMessage(task))
            setTalking(true)
          }}>
          Talk to Claude about this
        </Button>
      </section>
    )
  }

  const stored = rebuilt?.messages ?? chat?.messages ?? []
  const transcriptMissing = rebuilt?.transcriptMissing === true
  const busy = sending || replying

  async function send(text: string, retry: boolean) {
    setSending(true)
    const result = await sendToConversation(task.id, text)
    setSending(false)
    if (result.ok) return
    // Another tab's message is still being answered (409): nothing failed, the text stays.
    if (!retry) setDraft((now) => now || text)
    if (result.status !== 409) toast({ tone: 'warning', text: result.error })
  }

  const messages: ChatPanelMessage[] = stored.map((m) => ({
    from: m.from,
    time: clock(m.at),
    text: m.text,
    failed: m.failed,
    onRetry: m.failed && !busy && !transcriptMissing && canSave ? () => void send(m.text, true) : undefined,
  }))

  const act = async (as: 'terminal' | 'app') => {
    const result = await openConversation(task.id, as)
    if (!result.ok) toast({ tone: 'warning', text: result.error })
  }
  const canOpen = chat !== undefined && !transcriptMissing

  return (
    <div ref={root} className="flex flex-col gap-2">
      <ChatPanel
        title="Claude"
        inputId={INPUT_ID}
        emptyText="Nothing said yet. Edit the message and send it."
        messages={messages}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onSend={() => {
          const text = draft
          setDraft('')
          void send(text, false)
        }}
        busy={busy}
        typeWhileBusy
        sendDisabled={readOnly || !canSave || transcriptMissing}
        sendTitle={canSave ? undefined : CANNOT_SAVE_REASON}
        readOnly={readOnly}
      />
      {transcriptMissing && (
        <p role="status" className="caption text-muted">
          {TRANSCRIPT_GONE}
        </p>
      )}
      {canOpen && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon="terminal" onClick={() => void act('terminal')}>
            Continue in terminal
          </Button>
          {openIn === 'desktop' && (
            <Button variant="secondary" icon="external" aria-describedby={COPY_CAPTION_ID} onClick={() => void act('app')}>
              Open a copy in Claude
            </Button>
          )}
        </div>
      )}
      {canOpen && openIn === 'desktop' && (
        <p id={COPY_CAPTION_ID} className="caption text-muted">
          Claude desktop imports a copy of this conversation.
        </p>
      )}
    </div>
  )
}
