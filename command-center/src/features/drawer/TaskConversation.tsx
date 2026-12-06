import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import type { Task } from '../../../shared/model.ts'
import { sessionsByOwner } from '../../../shared/sessions.ts'
import { useNow } from '../../app/now.ts'
import { adoptConversation } from '../../data/api.ts'
import { cache, useLoaded, useSessions } from '../../data/cache.ts'
import { useCanSave } from '../../data/useCanSave.ts'
import { useSaveGate } from '../../data/useSaveGate.ts'
import { Button } from '../../ds/atoms/Button'
import { SessionRow } from '../../ds/molecules/SessionRow'
import { ChatPanel } from '../../ds/organisms/ChatPanel'
import { newTaskSessionPath } from '../projectSessions/newSession.ts'
import { lastActiveText, rowState } from '../projectSessions/sessionList.ts'
import { CONVERSATION_LINE, TRANSCRIPT_GONE } from '../session/general.ts'

/** HH:MM on the 24-hour clock, in the computer's time zone. */
const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })

/** A saved v1 conversation: the first time its task is opened it becomes the task's chat session. `gone` is its transcript missing. */
type Adoption = { state: 'working' } | { state: 'gone' } | { state: 'failed'; error: string }

/**
 * The conversation with Claude about a general task, or one that moved into a project and kept it (product/v2/flows/project-and-general-sessions.md
 * part B, T18.02). It is the task's one chat session, shown as one row (C-SES-18) that opens the session page, with no composer here. A v1 conversation
 * is turned into that session the first time it is shown; one whose transcript is gone shows its saved messages read-only, and Talk to Claude about this
 * starts a fresh session. Talk to Claude about this opens the empty session page with the title and details in the box, to edit before sending.
 */
export function TaskConversation({ task, readOnly, atConversation }: { task: Task; readOnly: boolean; atConversation: boolean }) {
  const navigate = useNavigate()
  const canSave = useCanSave()
  const gate = useSaveGate()
  const now = useNow()
  const loaded = useLoaded()
  const session = sessionsByOwner(useSessions(), { kind: 'task', taskId: task.id }).at(-1)
  const [adoption, setAdoption] = useState<Adoption>({ state: 'working' })
  const [attempt, setAttempt] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const chat = task.chat
  const adopting = loaded && !session && chat !== undefined

  useEffect(() => {
    if (!adopting) return
    let current = true
    void adoptConversation(task.id).then((result) => {
      if (!current) return
      if (result.ok) cache.settleSession(result.session)
      else setAdoption(result.gone ? { state: 'gone' } : { state: 'failed', error: result.error })
    })
    return () => void (current = false)
  }, [adopting, task.id, attempt])

  // Open conversation lands on the row: scrolled into view, focus on it.
  const found = session !== undefined
  useEffect(() => {
    if (!atConversation) return
    const row = root.current?.querySelector<HTMLElement>('a')
    row?.scrollIntoView({ block: 'center' })
    row?.focus({ preventScroll: true })
  }, [atConversation, found])

  const talk = (
    <Button variant="primary" icon="chat" disabled={canSave && readOnly} {...gate} onClick={() => navigate(newTaskSessionPath(task.id))}>
      Talk to Claude about this
    </Button>
  )

  if (session) {
    // Saved messages of an older conversation whose transcript is gone stay readable under the new session's row.
    const older = chat !== undefined && chat.sessionId !== session.claudeSessionId
    return (
      <div ref={root} className="flex flex-col gap-2">
        <section aria-label="Claude">
          <SessionRow
            title={session.title}
            state={rowState(session)}
            view={session.view}
            line={CONVERSATION_LINE}
            time={lastActiveText(session, now)}
            href={`/sessions/${encodeURIComponent(session.id)}`}
          />
        </section>
        {older && <Saved task={task} note={false} />}
      </div>
    )
  }

  if (chat && (adoption.state === 'gone' || adoption.state === 'failed')) {
    return (
      <div ref={root} className="flex flex-col items-start gap-2">
        <Saved task={task} note={adoption.state === 'gone' && chat.messages.some((m) => m.from === 'claude')} />
        {adoption.state === 'failed' && (
          <p role="alert" className="caption text-danger">
            Couldn&apos;t open this conversation: {adoption.error}
          </p>
        )}
        {adoption.state === 'failed' ? (
          <Button variant="secondary" icon="refresh" onClick={() => {
              setAdoption({ state: 'working' })
              setAttempt((n) => n + 1)
            }}>
            Try again
          </Button>
        ) : (
          talk
        )}
      </div>
    )
  }

  if (chat) return <section aria-label="Claude" aria-busy="true" className="caption text-muted">Opening the conversation…</section>

  return (
    <section className="flex flex-col items-start gap-2 rounded-md border border-dashed border-line-control px-4 py-3" aria-label="Claude">
      <p className="caption text-muted">Talk this through with Claude. The conversation is saved with the task.</p>
      {talk}
    </section>
  )
}

/** The messages saved on the task, read-only, with the note that the conversation cannot be continued. */
function Saved({ task, note }: { task: Task; note: boolean }) {
  const messages = (task.chat?.messages ?? []).map((m) => ({ from: m.from, time: clock(m.at), text: m.text, failed: m.failed }))
  return (
    <>
      <ChatPanel title="Earlier messages" inputId="cc-task-chat" messages={messages} readOnly />
      {note && (
        <p role="status" className="caption text-muted">
          {TRANSCRIPT_GONE}
        </p>
      )}
    </>
  )
}
