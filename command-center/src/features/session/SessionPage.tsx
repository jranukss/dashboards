import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import type { ClaudeSession } from '../../../shared/model.ts'
import { useMachineReport } from '../../app/useMachineReport.ts'
import { useNow } from '../../app/now.ts'
import { useConnection, useProject, useTask } from '../../data/cache.ts'
import { checkFolder, openProjectFolder } from '../../data/api.ts'
import { interruptSession, removeMessage, sendMessage } from '../../data/sessions.ts'
import { Button } from '../../ds/atoms/Button'
import { Skeleton } from '../../ds/atoms/Skeleton'
import { EmptyState } from '../../ds/molecules/EmptyState'
import { SessionNote } from '../../ds/molecules/SessionNote'
import { Composer } from '../../ds/organisms/Composer'
import { SessionHeader } from '../../ds/organisms/SessionHeader'
import { SessionLog } from '../../ds/organisms/SessionLog'
import { toast } from '../toasts/useToast.ts'
import { type Area, focusArea, useAreaKeys } from './areas.ts'
import { ChatItems } from './ChatItems.tsx'
import { durationText, errorLine, HELPER_UNREACHABLE } from './chatText.ts'
import { readDraft, writeDraft } from './drafts.ts'
import { headerMenuItems, type HeaderMenuState } from './headerMenu.ts'
import { DOCK, oldestCardHeading } from './dock.ts'
import { PromptDock } from './PromptDock.tsx'
import { CancelledReceipt } from './Receipts.tsx'
import { respondFocus } from './respondFocus.ts'
import { describeFocus, restoreFocus } from './restoreFocus.ts'
import { stoppedReceipt } from './stoppedReceipt.ts'
import { TerminalView } from './TerminalView.tsx'
import { useConversation } from './useConversation.ts'
import { useRequestStatus } from './useRequestStatus.ts'
import { useScrollFollow } from './useScrollFollow.ts'
import { useSessionControls } from './useSessionControls.ts'
import { useSessionRecord } from './useSessionRecord.ts'
import { useTurnStatus } from './useTurnStatus.ts'

const INPUT_ID = 'cc-session-input'
const MANY_REQUESTS = 'Answer the requests above first, or your message waits in the queue.'
const STOPPED = 'Stopped by you. Send a message to continue.'
/** Why Command Center stopped a session (`record.stopped.by`): C-CHAT-10 and C-CHAT-11. `delete` has no copy. C-CHAT-9 is `helper-stop`. */
const STOPPED_BY: Partial<Record<NonNullable<ClaudeSession['stopped']>['by'], string>> = {
  'helper-restart': 'Stopped because the background helper restarted. Send a message to continue.',
  'helper-stop': 'Stopped when the background helper was stopped. Send a message to continue.',
  archive: 'Stopped when the project was archived. Send a message to continue.',
}
const ARCHIVED = 'This project is archived. Unarchive it to continue.'
const READ_ONLY = { label: 'Read-only', description: "Claude can read files and search the web. It can't change anything." }
const TERMINAL_LATER = { terminal: 'Comes with the terminal view' }
/** In the terminal view the switch shows Terminal and cannot leave it yet (T17.04 adds the switch). */
const CHAT_LATER = { chat: 'Comes with the view switch' }

/** How long Claude has been working, refreshed every 10 s (never announced). */
function useElapsed(startedAt: number | undefined): string | undefined {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (startedAt === undefined) return
    const timer = setInterval(() => setNow(Date.now()), 10_000)
    return () => clearInterval(timer)
  }, [startedAt])
  return startedAt === undefined ? undefined : durationText(Math.max(0, now - startedAt))
}

/** `/sessions/:id`: one page per session, rebuilt from scratch when the id changes. */
export function SessionRoute() {
  const { id = '' } = useParams()
  return <SessionPage key={id} id={id} />
}

/**
 * A refusal the page keeps while its cause may still hold: it disables the box with its reason (the check made on open does not outrank it).
 * `cause` is what the refusal was made against (folder, archived, folder check); when that changes the refusal is stale and the open-time check decides again.
 */
interface Refusal {
  text: string
  folder: boolean
  cause: string
}

/**
 * A session as a full page (handoff/v2/screens/session-page.md): the header, the conversation, and the message box with what is queued
 * above it. Closing the page never stops Claude; only Stop does.
 */
export function SessionPage({ id }: { id: string }) {
  const location = useLocation()
  const navigate = useNavigate()
  const root = useRef<HTMLDivElement>(null)
  const conversation = useConversation(id)
  const liveState = conversation.live?.state
  const record = useSessionRecord(id)
  const session = record.status === 'ready' ? record.session : undefined
  const controls = useSessionControls(id, session)
  const now = useNow()

  const owner = session?.owner
  const task = useTask(owner?.kind === 'task' ? owner.taskId : undefined)
  const projectId = owner?.kind === 'project' ? owner.projectId : owner?.kind === 'task' ? task?.projectId : undefined
  const project = useProject(projectId)
  const archived = !!project?.closedAt

  const [draft, setDraft] = useState(() => readDraft(id))
  const [refused, setRefusal] = useState<Refusal>()
  const [sendError, setSendError] = useState<{ text: string; reason: string }>()
  const [folderGone, setFolderGone] = useState(false)
  const cause = `${session?.cwd}|${project?.closedAt}|${folderGone}`
  // What the refusal was made against changed: it is stale for good (it does not come back if the cause changes back).
  if (refused && refused.cause !== cause) setRefusal(undefined)
  const refusal = refused
  const connection = useConnection()
  const cliMissing = useMachineReport()?.rows.some((row) => row.id === 'claude-cli' && row.state !== 'found') ?? false
  // Where Juan came from, found again after Close (the opener of a page is destroyed with it).
  const [opener] = useState(() => describeFocus(document.activeElement))

  const cwd = session?.cwd
  useEffect(() => {
    if (!cwd || owner?.kind === 'general') return
    let current = true
    checkFolder(cwd).then(
      (result) => current && setFolderGone(!result.ok),
      () => undefined,
    )
    return () => {
      current = false
    }
    // Once per folder: the owner kind never changes for a session.
  }, [cwd]) // oxlint-disable-line react-hooks/exhaustive-deps

  const working = liveState === 'working'
  const activity = conversation.live?.state === 'working' ? conversation.live.activity : undefined
  const waiting = liveState === 'waiting'
  const prompts = conversation.prompts
  const lastResult = conversation.items.findLast((item) => item.kind === 'result')
  const stoppedText = session?.state === 'stopped' && session.stopped ? STOPPED_BY[session.stopped.by] : undefined
  const finishedLine = lastResult?.kind === 'result' ? (lastResult.interrupted ? STOPPED : lastResult.isError ? errorLine(lastResult.error) : 'Claude finished') : 'Claude finished'
  const finished = stoppedText ?? finishedLine
  const receipt = stoppedReceipt(session)
  const turn = useTurnStatus(liveState, finished)
  const requestStatus = useRequestStatus(prompts, conversation.loaded, INPUT_ID)
  const elapsed = useElapsed(conversation.live?.state === 'working' ? conversation.live.startedAt : undefined)

  const last = conversation.items.at(-1)
  const { jump, jumpToEnd } = useScrollFollow(root, {
    changeKey: `${conversation.loaded}:${conversation.items.length - conversation.earlierCount}:${last?.id}:${last && 'text' in last ? last.text.length : 0}`,
    prepended: conversation.earlierCount,
    onTop: conversation.hasOlder ? () => void conversation.loadOlder() : undefined,
  })

  // An archived project's session is read-only history, so it never shows its terminal.
  const terminalView = session?.view === 'terminal' && !archived
  const areas = useMemo<Area[]>(() => {
    const header = () => root.current?.querySelector<HTMLElement>('.cc-shead') ?? null
    const headerArea: Area = {
      id: 'header',
      within: header,
      // The View switch; without one (or with it disabled) the header's first link.
      target: () => {
        const choice = header()?.querySelector<HTMLButtonElement>('[role="radio"][aria-checked="true"]')
        return choice && !choice.disabled ? choice : (header()?.querySelector<HTMLElement>('a[href]') ?? null)
      },
    }
    // Terminal view: two areas, so either key toggles between them.
    if (terminalView) return [headerArea, { id: 'terminal', target: () => root.current?.querySelector<HTMLElement>('.cc-term .xterm-helper-textarea') ?? null }]
    return [
      headerArea,
      { id: 'messages', target: () => root.current?.querySelector<HTMLElement>('.cc-slog__scroll') ?? null },
      // The oldest card's heading, the element Respond focuses; none while no card waits, so the stop is skipped.
      { id: 'requests', within: () => root.current?.querySelector(DOCK) ?? null, target: () => oldestCardHeading(root.current) },
      { id: 'box', target: () => document.getElementById(INPUT_ID) },
    ]
  }, [terminalView])
  useAreaKeys(areas)

  // What had focus goes away (Stop, a removed row, "New messages"): focus lands in the box or a neighbour, never on the body.
  const afterStop = useRef(false)
  const afterRemove = useRef<number>(undefined)
  useEffect(() => {
    if (working) afterStop.current = false
    else if (afterStop.current) {
      afterStop.current = false
      document.getElementById(INPUT_ID)?.focus()
    }
  }, [working])
  const queuedCount = conversation.queued.length
  useEffect(() => {
    const to = afterRemove.current
    if (to === undefined) return
    afterRemove.current = undefined
    if (to < 0) document.getElementById(INPUT_ID)?.focus()
    else root.current?.querySelectorAll<HTMLElement>('.cc-composer__qitem button')[to]?.focus()
  }, [queuedCount])

  // Opening an existing session lands on its title; Respond on the oldest card's heading (once the requests are read); a session just started in the box.
  const opened = useRef<string>(undefined)
  const cardCount = prompts.length
  useEffect(() => {
    if (!session || opened.current === location.key) return
    if ((location.state as { focus?: string } | null)?.focus === 'card' && !conversation.loaded) return
    opened.current = location.key
    const where = respondFocus(location.state, cardCount)
    if (where === 'card') oldestCardHeading(root.current)?.focus()
    else if (where === 'composer') document.getElementById(INPUT_ID)?.focus()
    else root.current?.querySelector<HTMLElement>('.cc-shead__title')?.focus()
  }, [session, location.key, location.state, conversation.loaded, cardCount])

  // A card Juan was on is answered and leaves: focus goes to the next card's heading, else the box, never the body.
  const inDock = useRef(false)
  useEffect(() => {
    const el = root.current
    const track = (event: FocusEvent) => {
      inDock.current = event.target instanceof Element && !!event.target.closest(DOCK)
    }
    el?.addEventListener('focusin', track)
    return () => el?.removeEventListener('focusin', track)
  }, [])
  useEffect(() => {
    if (!inDock.current || (document.activeElement && document.activeElement !== document.body)) return
    inDock.current = false
    ;(oldestCardHeading(root.current) ?? document.getElementById(INPUT_ID))?.focus()
  }, [cardCount])

  if (record.status === 'missing')
    return (
      <EmptyState title="That session isn't here any more" icon="chat" headingLevel={2} action="Back to Home" actionIcon="home" onAction={() => navigate('/')}>
        It may have been deleted, or the address is wrong.
      </EmptyState>
    )

  const ownerHref = owner?.kind === 'task' && task ? `/projects/${task.projectId}?task=${task.id}` : projectId ? `/projects/${projectId}` : '/general'
  const crumbs = [
    ...(project ? [{ label: project.name, href: `/projects/${project.id}`, color: project.color }] : owner?.kind === 'general' ? [{ label: 'General conversations', href: '/general' }] : []),
    ...(task ? [{ label: task.title, href: ownerHref }] : []),
    ...(session ? [{ label: session.title }] : []),
  ]

  const state = working ? 'working' : waiting ? 'waiting' : session?.state === 'stopped' || session?.state === 'failed' ? 'stopped' : 'idle'
  const menuState: HeaderMenuState = archived ? 'archived' : working ? 'working' : waiting ? 'waiting' : session?.state === 'failed' ? 'error' : session?.state === 'stopped' ? 'stopped' : 'idle'

  const close = () => {
    // A page opened from a link or a reload has nothing before it in the app: go to its owner.
    if (location.key === 'default') navigate(ownerHref, { replace: true })
    else navigate(-1)
    restoreFocus(opener)
  }
  const openFolder = async () => {
    if (!projectId) return toast({ tone: 'warning', text: "Open folder isn't available for general conversations yet." })
    const opened = await openProjectFolder(projectId)
    if (!opened.ok) toast({ tone: 'warning', text: opened.error })
  }

  const setText = (text: string) => {
    setDraft(text)
    writeDraft(id, text)
  }
  const send = async (text: string) => {
    setSendError(undefined)
    const sent = await sendMessage(id, text)
    if (sent.ok) {
      setRefusal(undefined)
      return
    }
    if (sent.status === 409 && /archived/i.test(sent.error)) setRefusal({ text: ARCHIVED, folder: false, cause })
    else if (sent.status === 422 && sent.reason) setRefusal({ text: `Can't send: ${sent.reason}.`, folder: /folder/i.test(sent.reason), cause })
    else return setSendError({ text, reason: sent.error })
    // Claude never got it: the words go back in the box.
    setDraft((typed) => typed || text)
    writeDraft(id, readDraft(id) || text)
  }
  const onSend = () => {
    const text = draft.trim()
    if (!text) return
    setText('')
    void send(text)
  }
  const remove = async (messageId: string) => {
    // Focus goes to the next row's Remove, else the previous one's, else the box, once the row has left (its index in the new list).
    const rows = conversation.queued
    const at = rows.findIndex((row) => row.id === messageId)
    afterRemove.current = rows.length <= 1 ? -1 : at < rows.length - 1 ? at : at - 1
    const removed = await removeMessage(id, messageId)
    // 409: Claude took it (or it is gone) while the button was pressed; the stream shows the row where it is now.
    if (!removed.ok && removed.status !== 409) {
      afterRemove.current = undefined
      toast({ tone: 'warning', text: removed.error })
    }
  }

  const changeFolder = projectId ? (
    <Button size="sm" variant="secondary" onClick={() => navigate(`/projects/${projectId}/context`)}>
      Change folder
    </Button>
  ) : undefined
  let gate: { reason: ReactNode; action?: ReactNode } | undefined
  if (archived) gate = { reason: ARCHIVED }
  else if (connection === 'unreachable') gate = { reason: HELPER_UNREACHABLE }
  else if (refusal) gate = { reason: refusal.text, action: refusal.folder ? changeFolder : undefined }
  else if (folderGone) gate = { reason: `Can't send: ${project?.name ?? 'This'}'s folder isn't on this machine any more.`, action: changeFolder }
  else if (cliMissing)
    gate = {
      reason: (
        <>
          Couldn't start Claude: Claude Code wasn't found. See <a href="/settings#machine">Settings → Machine</a>.
        </>
      ),
    }

  return (
    <div ref={root} className="cc-session">
      <SessionHeader
        title={session?.title ?? 'Session'}
        crumbs={crumbs}
        state={session ? state : undefined}
        pulse={turn.pulse}
        activity={activity}
        folder={cwd?.split(/[\\/]/).filter(Boolean).at(-1)}
        fullFolder={cwd}
        menu={headerMenuItems(menuState, { onStop: () => void interruptSession(id), onOpenFolder: () => void openFolder(), onClose: close })}
        readOnly={archived}
        hideView={archived}
        view={terminalView ? 'terminal' : 'chat'}
        disabledViews={terminalView ? CHAT_LATER : TERMINAL_LATER}
      />
      {terminalView ? (
        <div className="cc-session__body">
          <TerminalView sessionId={id} onAreaKey={(direction) => focusArea(areas, direction)} />
        </div>
      ) : (
        <div className="cc-session__body">
          <SessionLog
            working={working ? { activity, elapsed, pulse: turn.pulse } : undefined}
            waiting={waiting ? 'Waiting for you' : undefined}
            jump={jump}
            onJump={() => {
              jumpToEnd()
              root.current?.querySelector<HTMLElement>('.cc-slog__scroll')?.focus()
            }}
            status={requestStatus || turn.status}
          >
            {conversation.loaded ? (
              <>
                {conversation.hasOlder || conversation.loadingOlder ? <p className="caption cc-session__older">{conversation.loadingOlder ? 'Loading earlier messages…' : 'Scroll up for earlier messages.'}</p> : null}
                {conversation.transcriptGone ? (
                  <SessionNote kind="info">Can't show earlier messages: this conversation's transcript is gone. New messages start a fresh conversation.</SessionNote>
                ) : null}
                {conversation.historyFailed ? <SessionNote kind="error">Couldn't load the earlier messages.</SessionNote> : null}
                <ChatItems items={conversation.items} now={now} earlierCount={conversation.earlierCount} />
                {receipt ? <CancelledReceipt line={receipt.line} reason={receipt.reason} /> : null}
                {stoppedText ? <SessionNote kind="stopped">{stoppedText}</SessionNote> : null}
                {sendError ? (
                  <SessionNote
                    kind="error"
                    action={
                      <Button size="sm" variant="ghost" icon="refresh" onClick={() => void send(sendError.text)}>
                        Try again
                      </Button>
                    }
                  >
                    {`Couldn't send: ${sendError.reason}.`}
                  </SessionNote>
                ) : null}
              </>
            ) : (
              <div aria-busy="true">
                <Skeleton lines={4} />
              </div>
            )}
          </SessionLog>
          <div className="cc-session__col">
            <PromptDock sessionId={id} prompts={prompts} unreachable={connection === 'unreachable'} />
            <Composer
              inputId={INPUT_ID}
              value={draft}
              onChange={(e) => setText(e.target.value)}
              onSend={onSend}
              onStop={() => {
                afterStop.current = true
                void interruptSession(id)
              }}
              working={working}
              waiting={waiting}
              disabledReason={gate?.reason}
              disabledAction={gate?.action}
              hint={prompts.length > 1 && !gate ? MANY_REQUESTS : undefined}
              mode={controls.mode}
              onModeChange={controls.onModeChange}
              models={controls.models}
              model={controls.model}
              onModelChange={controls.onModelChange}
              lockedMode={session?.readOnly ? READ_ONLY : undefined}
              queued={conversation.queued.map((item) => ({ id: item.id, text: item.text }))}
              onRemoveQueued={(messageId) => void remove(messageId)}
            />
          </div>
        </div>
      )}
    </div>
  )
}
