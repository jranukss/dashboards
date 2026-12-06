import { useEffect, useId, useRef, useState } from 'react'
import { duration } from '../../../shared/dates.ts'
import type { Task } from '../../../shared/model.ts'
import { useNow } from '../../app/now.ts'
import { useFields } from '../../data/cache.ts'
import { useSaveGate } from '../../data/useSaveGate.ts'
import { Button } from '../../ds/atoms/Button'
import { Icon } from '../../ds/atoms/Icon'
import { appSessionOf, endedRun, openInClaude, openLabel, resumeInChat } from '../claude/respondClaude.ts'
import { useOpenAppSession, useOpenConversation } from '../claude/useOpenAppSession.ts'

/** Whether a v1 background conversation can continue in chat: it waits for Juan and its process is gone (R-CL-30, Q-003). */
const canResume = (task: Task): boolean => task.status === 'waiting' && endedRun(task)

/**
 * The Waiting banner of the drawer (handoff/screens/task-drawer.md): the whole question, and how to answer it. A desktop
 * conversation is answered in the desktop app (Respond), a session the app runs on its own page (Respond); a v1 background run Respond
 * continues in chat, as an app session. One Juan or an archive stopped has Respond too, without a question, so he can go on (R-CL-30, Q-038).
 */
export function WaitingBanner({ task, readOnly, focusReply }: { task: Task; readOnly: boolean; focusReply: boolean }) {
  const { session } = task
  const gate = useSaveGate()
  const openIn = useFields().settings?.openIn ?? 'desktop'
  const openApp = useOpenAppSession()
  const now = useNow()
  const [opening, setOpening] = useState(false)
  const desktop = session?.kind === 'desktop'
  const app = appSessionOf(task)
  const shown = !readOnly && !!session && !session.launch && task.status === 'waiting' && (desktop || !!app || canResume(task))
  const banner = useRef<HTMLElement>(null)
  /** The drawer that focus was in while it was in the banner, so it can be given back when the banner goes away (QA07.06-01). */
  const holding = useRef<Element | null>(null)
  useEffect(() => {
    if (shown) return
    // The task left Waiting and Respond unmounted under focus: the drawer's heading, not the page.
    const drawer = holding.current
    holding.current = null
    if (drawer && (!document.activeElement || document.activeElement === document.body)) drawer.querySelector<HTMLElement>('h2')?.focus()
  }, [shown])
  if (!shown || !session) return null
  const asked = session.question !== undefined && session.askedAt !== undefined ? duration(now - session.askedAt, now) : undefined

  return (
    <section
      ref={banner}
      className="flex flex-col items-start gap-2 rounded-md bg-status-waiting-soft px-4 py-3 text-status-waiting-ink"
      aria-label="Claude is asking"
      onFocus={() => {
        holding.current = banner.current?.closest('[role="dialog"]') ?? null
      }}
      onBlur={(e) => {
        if (!banner.current?.contains(e.relatedTarget as Node | null) && e.relatedTarget) holding.current = null
      }}
    >
      {session.question !== undefined && (
        <>
          <p className="small inline-flex items-center gap-1_5 font-semibold">
            <Icon name="chat" size={14} />
            {asked === undefined ? 'Claude is asking' : `Claude is asking · ${asked === 'now' ? 'just now' : `${asked} ago`}`}
          </p>
          <p className="small max-h-48 self-stretch overflow-y-auto whitespace-pre-wrap" tabIndex={0} aria-label="The question">
            {session.question}
          </p>
        </>
      )}
      {desktop ? (
        <>
          <Button
            variant="primary"
            icon="external"
            loading={opening}
            {...gate}
            onClick={() => {
              setOpening(true)
              void openInClaude(task, openIn).finally(() => setOpening(false))
            }}
          >
            Respond
          </Button>
          <p className="caption">Opens this conversation in the Claude desktop app. Answer there.</p>
        </>
      ) : app ? (
        <>
          <Button variant="primary" icon="chat" onClick={() => openApp(app)}>
            Respond
          </Button>
          <p className="caption">Opens this session. Answer on its page.</p>
        </>
      ) : (
        <ResumeInChat task={task} focus={focusReply} />
      )}
    </section>
  )
}

/** Respond for a v1 conversation that waits for Juan: it becomes an app session and its page opens. Takes focus when the drawer was opened by Respond. */
function ResumeInChat({ task, focus }: { task: Task; focus: boolean }) {
  const gate = useSaveGate()
  const openApp = useOpenAppSession()
  const [opening, setOpening] = useState(false)
  const button = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (focus) button.current?.querySelector('button')?.focus()
  }, [focus])
  return (
    <div ref={button} className="flex flex-col items-start gap-2">
      <Button
        variant="primary"
        icon="chat"
        loading={opening}
        {...gate}
        onClick={() => {
          setOpening(true)
          void resumeInChat(task.id)
            .then((sessionId) => sessionId && openApp(sessionId))
            .finally(() => setOpening(false))
        }}
      >
        Respond
      </Button>
      <p className="caption">Opens this conversation in chat. Answer on its page.</p>
    </div>
  )
}

/** Open conversation for a v1 conversation whose run ended: it becomes an app session and its page opens (T18.01). */
export function ContinueInChat({ task }: { task: Task }) {
  const gate = useSaveGate()
  const open = useOpenConversation()
  const [opening, setOpening] = useState(false)
  return (
    <Button
      variant="secondary"
      icon="chat"
      loading={opening}
      {...gate}
      onClick={() => {
        setOpening(true)
        void resumeInChat(task.id)
          .then((sessionId) => sessionId && open(sessionId))
          .finally(() => setOpening(false))
      }}
    >
      Open conversation
    </Button>
  )
}

/** Open conversation for a session the app runs: its page. */
export function OpenConversation({ sessionId, variant = 'secondary' }: { sessionId: string; variant?: 'secondary' | 'ghost' }) {
  const open = useOpenConversation()
  return (
    <Button variant={variant} icon="chat" onClick={() => open(sessionId)}>
      Open conversation
    </Button>
  )
}

/** Open in Claude, Open a copy in Claude or Open in a terminal, by the kind of session and Settings (CR-001, CR-003). */
export function OpenInClaude({ task, variant = 'secondary' }: { task: Task; variant?: 'secondary' | 'ghost' }) {
  const openIn = useFields().settings?.openIn ?? 'desktop'
  const gate = useSaveGate()
  const [opening, setOpening] = useState(false)
  const desktop = task.session?.kind === 'desktop'
  const copyCaption = useId()
  const copy = !desktop && openIn === 'desktop'
  return (
    <>
      <Button
        variant={variant}
        icon={!desktop && openIn === 'terminal' ? 'terminal' : 'external'}
        loading={opening}
        {...gate}
        aria-describedby={copy ? copyCaption : undefined}
        onClick={() => {
          setOpening(true)
          void openInClaude(task, openIn).finally(() => setOpening(false))
        }}
      >
        {openLabel(task, openIn)}
      </Button>
      {copy && (
        <span id={copyCaption} className="cc-sr">
          Claude desktop imports a copy of this conversation.
        </span>
      )}
    </>
  )
}
