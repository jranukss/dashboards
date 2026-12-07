import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import type { ClaudeSession } from '../../../shared/model.ts'
import { useMachineReport } from '../../app/useMachineReport.ts'
import { useNow } from '../../app/now.ts'
import { useConnection, useProject, useTask } from '../../data/cache.ts'
import { checkFolder, openProjectFolder } from '../../data/api.ts'
import { interruptSession, sendMessage } from '../../data/sessions.ts'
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
import { deleteSessionWithUndo } from './deleteSession.ts'
import { readDraft, writeDraft } from './drafts.ts'
import { GENERAL_CRUMB, GENERAL_NO_FOLDER, READ_ONLY } from './general.ts'
import { headerMenuItems, type HeaderMenuState } from './headerMenu.ts'
import { DOCK, oldestCardHeading } from './dock.ts'
import { PromptDock } from './PromptDock.tsx'
import { CancelledReceipt } from './Receipts.tsx'
import { respondFocus } from './respondFocus.ts'
import { describeFocus, restoreFocus } from './restoreFocus.ts'
import { stoppedReceipt } from './stoppedReceipt.ts'
import { SwitchConfirm } from './SwitchConfirm.tsx'
import { switchingText } from './switchText.ts'
import { TerminalView } from './TerminalView.tsx'
import { useConversation } from './useConversation.ts'
import { usePausedMessages } from './usePausedMessages.ts'
import { useRequestStatus } from './useRequestStatus.ts'
import { useScrollFollow } from './useScrollFollow.ts'
import { useSessionControls } from './useSessionControls.ts'
import { useSessionRecord } from './useSessionRecord.ts'
import { useSessionRename } from './useSessionRename.ts'
import { useTurnStatus } from './useTurnStatus.ts'
import { useViewSwitch } from './useViewSwitch.ts'

const INPUT_ID = 'cc-session-input'
const MANY_REQUESTS = 'Answer the requests above first, or your message waits in the queue.'
const STOPPED = 'Stopped by you. Send a message to continue.'
/** Why Command Center stopped a session (`record.stopped.by`): C-CHAT-10 and C-CHAT-11; a delete that Undo took back reads as Stop does (C-CHAT-8, sessions.md rule 23). C-CHAT-9 is `helper-stop`. */
const STOPPED_BY: Record<NonNullable<ClaudeSession['stopped']>['by'], string> = {
  delete: STOPPED,
  'helper-restart': 'Stopped because the background helper restarted. Send a message to continue.',
  'helper-stop': 'Stopped when the background helper was stopped. Send a message to continue.',
  archive: 'Stopped when the project was archived. Send a message to continue.',
}
const ARCHIVED = 'This project is archived. Unarchive it to continue.'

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
  const record = useSessionRecord(id)
  const session = record.status === 'ready' ? record.session : undefined
  const conversation = useConversation(id, session?.view)
  const liveState = conversation.live?.state
  const controls = useSessionControls(id, session)
  const rename = useSessionRename(id, session?.title)
  // Set while a delete runs: the record leaves the cache before the page does, and must not flash "isn't here any more".
  const [leaving, setLeaving] = useState(false)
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
    // A conversation runs in the app's own folder, not in a project's.
    if (!cwd || owner?.kind === 'general' || session?.readOnly) return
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
  const held = usePausedMessages({
    sessionId: id,
    inputId: INPUT_ID,
    root,
    paused: conversation.paused,
    queued: conversation.queued,
    loaded: conversation.loaded,
    lift: conversation.lift,
    takeLift: conversation.takeLift,
    archived,
    base: `${liveState}|${prompts.map((prompt) => prompt.promptId).join(',')}`,
  })

  const last = conversation.items.at(-1)
  // A turn that the stop interrupted already ends with C-CHAT-8, so the row of a delete's stop is not said twice.
  const stoppedRow = stoppedText === STOPPED && last?.kind === 'result' && last.interrupted ? undefined : stoppedText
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

  // A turn that runs or a request that waits needs Juan's word before the switch stops it; queued messages (chat only) would pause.
  const queuedCount = conversation.queued.length
  const viewSwitch = useViewSwitch(id, session, () => {
    if (terminalView) return session?.state === 'working' || session?.state === 'waiting' ? { reason: session.state, queued: 0 } : undefined
    return working || waiting ? { reason: waiting ? 'waiting' : 'working', queued: queuedCount } : undefined
  })
  // After a switch focus goes into the new view: the terminal takes it as it opens (`focusOnOpen`), the box when the chat is back.
  const { arriving, switching, arrived } = viewSwitch
  useEffect(() => {
    if (switching || !arriving || terminalView !== (arriving === 'terminal')) return
    if (arriving === 'chat') document.getElementById(INPUT_ID)?.focus()
    arrived()
  }, [arriving, switching, terminalView, arrived])

  // What had focus goes away (Stop, "New messages"): focus lands in the box, never on the body. A removed or sent row is `usePausedMessages`'.
  const afterStop = useRef(false)
  useEffect(() => {
    if (working) afterStop.current = false
    else if (afterStop.current) {
      afterStop.current = false
      document.getElementById(INPUT_ID)?.focus()
    }
  }, [working])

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

  if (record.status === 'missing' && leaving) return null
  if (record.status === 'missing')
    return (
      <EmptyState title="That session isn't here any more" icon="chat" headingLevel={2} action="Back to Home" actionIcon="home" onAction={() => navigate('/')}>
        It may have been deleted, or the address is wrong.
      </EmptyState>
    )

  const ownerHref = owner?.kind === 'task' && task ? (task.projectId === undefined ? `/general?task=${task.id}` : `/projects/${task.projectId}?task=${task.id}`) : projectId ? `/projects/${projectId}` : owner?.kind === 'general' ? '/conversations' : '/general'
  const crumbs = [
    ...(project ? [{ label: project.name, href: `/projects/${project.id}`, color: project.color }] : owner?.kind === 'general' ? [{ label: GENERAL_CRUMB, href: '/conversations' }] : task ? [{ label: 'General tasks', href: '/general' }] : []),
    ...(task ? [{ label: task.title, href: ownerHref }] : []),
    ...(session ? [{ label: session.title }] : []),
  ]

  // The live state wins; a record with no live state (none, or a conversation moved in from v1) says what the card says (BUG-123).
  const shown = (liveState === 'none' ? undefined : liveState) ?? (session?.state === 'working' || session?.state === 'waiting' ? session.state : undefined)
  const state = shown === 'working' ? 'working' : shown === 'waiting' ? 'waiting' : session?.state === 'stopped' || session?.state === 'failed' ? 'stopped' : 'idle'
  const menuState: HeaderMenuState = archived ? 'archived' : working ? 'working' : waiting ? 'waiting' : session?.state === 'failed' ? 'error' : session?.state === 'stopped' ? 'stopped' : 'idle'

  const close = () => {
    // A page opened from a link or a reload has nothing before it in the app: go to its owner.
    if (location.key === 'default') navigate(ownerHref, { replace: true })
    else navigate(-1)
    restoreFocus(opener)
  }
  // A task's session goes with its task (T15.08), and an archived project's sessions are read-only.
  const canDelete = session !== undefined && owner?.kind !== 'task' && !archived
  const removeSession = async () => {
    if (!session) return
    setLeaving(true)
    if (!(await deleteSessionWithUndo(session))) return setLeaving(false)
    navigate(owner?.kind === 'general' ? '/conversations' : `/projects/${projectId}/sessions`, { replace: true })
  }
  // Enter in the title field saves, as blur does.
  const onTitleKey = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement) || !event.target.classList.contains('cc-shead__edit')) return
    event.preventDefault()
    rename.commitByKey()
  }
  const openFolder = async () => {
    if (!projectId) return toast({ tone: 'warning', text: GENERAL_NO_FOLDER })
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

  const changeFolder = projectId ? (
    <Button size="sm" variant="secondary" onClick={() => navigate(`/projects/${projectId}/context`)}>
      Change folder
    </Button>
  ) : undefined
  // C-CHAT-16: the folder is gone, found when the page opened or by a send that was refused for it.
  const folderMissing = folderGone || !!refusal?.folder
  let gate: { reason: ReactNode; action?: ReactNode } | undefined
  if (switching) gate = { reason: `${switchingText(switching)}…` }
  else if (archived) gate = { reason: ARCHIVED }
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
    <div ref={root} className="cc-session" onKeyDown={onTitleKey}>
      {/* The field stands in for the title while it is edited, and a page keeps its h1 (WCAG 2.4.6). */}
      {rename.editing ? <h1 className="cc-sr">{session?.title}</h1> : null}
      <SessionHeader
        title={session?.title ?? 'Session'}
        crumbs={crumbs}
        state={session ? state : undefined}
        pulse={turn.pulse}
        activity={activity}
        folder={cwd?.split(/[\\/]/).filter(Boolean).at(-1)}
        fullFolder={cwd}
        menu={headerMenuItems(menuState, { onStop: () => void interruptSession(id), onOpenFolder: () => void openFolder(), onClose: close, onDelete: canDelete ? () => void removeSession() : undefined })}
        editing={rename.editing}
        draft={rename.draft}
        onDraftChange={(e) => rename.setDraft(e.target.value)}
        onCommit={rename.commit}
        onCancel={rename.cancel}
        onRename={session ? rename.start : undefined}
        readOnly={archived}
        hideView={archived}
        view={terminalView ? 'terminal' : 'chat'}
        onViewChange={viewSwitch.pick}
        viewDisabled={switching !== undefined}
      />
      <div className="cc-sr" aria-live="polite">
        {switching ? switchingText(switching) : ''}
      </div>
      {viewSwitch.ask ? <SwitchConfirm ask={viewSwitch.ask} onCancel={viewSwitch.cancel} onConfirm={viewSwitch.confirm} /> : null}
      {rename.error ? <SessionNote kind="error">{rename.error}</SessionNote> : null}
      {terminalView ? (
        <div className="cc-session__body">
          <TerminalView sessionId={id} onAreaKey={(direction) => focusArea(areas, direction)} focusOnOpen={arriving === 'terminal'} />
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
            status={held.status || requestStatus || turn.status}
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
                {stoppedRow ? <SessionNote kind="stopped">{stoppedRow}</SessionNote> : null}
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
              readOnly={archived}
              paused={held.paused}
              queued={held.queued}
              onSendPaused={held.onSendPaused}
              onRemovePaused={held.onRemovePaused}
              onRemoveQueued={held.onRemoveQueued}
              onEdit={held.onEdit}
              editing={held.editing}
              onEditChange={held.onEditChange}
              onEditSave={held.onEditSave}
              onEditCancel={held.onEditCancel}
              note={held.note}
              onResume={held.onResume}
              onRemoveAllPaused={held.onRemoveAllPaused}
              pausedBusy={held.pausedBusy}
              pausedDisabled={{ all: connection === 'unreachable', send: switching !== undefined || folderMissing }}
            />
          </div>
        </div>
      )}
    </div>
  )
}
