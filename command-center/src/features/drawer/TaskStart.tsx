import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { duration } from '../../../shared/dates.ts'
import type { Project, Task, TaskSession } from '../../../shared/model.ts'
import { isWorking } from '../../../shared/runs.ts'
import { useNow } from '../../app/now.ts'
import { useLiveReadings } from '../../data/live.ts'
import { useCanSave } from '../../data/useCanSave.ts'
import { useSaveGate } from '../../data/useSaveGate.ts'
import { Button } from '../../ds/atoms/Button'
import { Icon } from '../../ds/atoms/Icon'
import { LiveDot } from '../../ds/atoms/LiveDot'
import { LAUNCH_WAIT_MS, launchTryAgainAt, pendingLaunch } from '../../pages/boardCards.ts'
import { MoreOptionsDialog } from '../dialogs/MoreOptionsDialog.tsx'
import { REMEDY_LABEL, remedyFor, remedyPath, retryClaude, startClaude, stopClaude, useStartState } from '../claude/startClaude.ts'
import { appSessionOf } from '../claude/respondClaude.ts'
import { HELPER_UNREACHABLE } from '../session/chatText.ts'
import { OpenConversation, OpenInClaude } from './TaskRespond.tsx'

/** Inline under the banner (or the dashed card) when a start failed: the task is as it was. Change folder and Settings go where the reason says. */
function StartError({ task }: { task: Task }) {
  const navigate = useNavigate()
  const failure = useStartState().errors.get(task.id)
  if (failure?.surface !== 'drawer') return null
  const remedy = remedyFor(failure.reason)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p role="alert" className="caption text-danger">
        Couldn&apos;t start Claude: {failure.reason}
      </p>
      {remedy && (
        <Button size="sm" variant="secondary" onClick={() => navigate(remedyPath(remedy, task.projectId))}>
          {REMEDY_LABEL[remedy]}
        </Button>
      )}
    </div>
  )
}

/**
 * The launch banner (handoff/screens/task-drawer.md, "Task drawer states" #4): the link was opened and Claude desktop has not started
 * the session. Under 2 minutes it says what to do there; after that, Try again. The launch never times out (Q-024).
 */
export function LaunchBanner({ task }: { task: Task }) {
  const launch = pendingLaunch(task)
  const tryAgainAt = launchTryAgainAt(task)
  const now = useNow(tryAgainAt === undefined ? [] : [tryAgainAt])
  const gate = useSaveGate()
  const starting = useStartState().starting.has(task.id)
  if (!launch) return null
  const waited = now - launch.at
  const stalled = waited >= LAUNCH_WAIT_MS
  const ago = duration(waited, now)

  return (
    <section className="flex flex-col items-start gap-2 rounded-md bg-surface-2 px-4 py-3" aria-label="Claude launch">
      <p className="small inline-flex items-center gap-1_5 text-ink-2">
        <Icon name="clock" size={14} />
        {stalled ? `Opened in Claude desktop ${ago === 'now' ? 'just now' : `${ago} ago`}.` : 'Opened in Claude desktop · confirm the folder and press send'}
      </p>
      {stalled && (
        <>
          <p className="caption text-muted">Not started yet? Press send in Claude desktop, or try again. Moving this task out of In progress cancels it.</p>
          <Button variant="secondary" icon="refresh" loading={starting} {...gate} onClick={() => void retryClaude(task.id, 'drawer')}>
            Try again
          </Button>
        </>
      )}
      <StartError task={task} />
    </section>
  )
}

/** An archived project's task whose conversation is in the Claude desktop app and still running there (task-drawer.md, "Archived project"). */
export function DesktopStillRunning({ task, readOnly }: { task: Task; readOnly: boolean }) {
  const { session } = task
  if (!readOnly || session?.kind !== 'desktop' || session.stopped || !['progress', 'waiting'].includes(task.status)) return null
  return (
    <div className="flex flex-col items-start gap-2 rounded-md bg-surface-2 px-4 py-3">
      <p className="small text-ink-2" role="status">
        Still running in the Claude desktop app.
      </p>
      <OpenInClaude task={task} />
    </div>
  )
}

/** "Claude is working. Editing calc.py, started 2 min ago in the Claude desktop app." (handoff/screens/task-drawer.md, the Working banner). */
function workingText(session: TaskSession, activity: string | undefined, now: number): string {
  const ago = duration(now - session.startedAt, now)
  const started = ago === 'now' ? 'just now' : `${ago} ago`
  return `Claude is working${activity ? `. ${activity}` : ''}, started ${started}${session.kind === 'app' ? '' : session.kind === 'desktop' ? ' in the Claude desktop app' : ' in the background'}.`
}

/**
 * The live banner of a task Claude is working on (R-CL-24): what it is doing now and since when, Open conversation (Open in Claude, a copy, for a
 * v1 background run) and Stop (R-CL-34). "Stopped by you" shows in its place once a run was stopped.
 */
export function LiveBanner({ task, readOnly }: { task: Task; readOnly: boolean }) {
  const gate = useSaveGate()
  const [stopping, setStopping] = useState(false)
  const strip = useRef<HTMLElement>(null)
  const session = task.session
  const activity = useLiveReadings().get(task.id)?.entry.activity
  const now = useNow()
  const live = isWorking(task, readOnly)
  const app = appSessionOf(task)
  /** Focus is in the strip, and the drawer it is in, so that it can be given back when the strip goes away. */
  const holding = useRef<Element | null>(null)
  useEffect(() => {
    if (live) return
    // The strip went away (Stop, or the run ended) while it had focus: the drawer's heading, which it also takes on open, not the page.
    const drawer = holding.current
    holding.current = null
    if (drawer && (!document.activeElement || document.activeElement === document.body)) drawer.querySelector<HTMLElement>('h2')?.focus()
  }, [live])
  if ((session?.kind === 'background' || session?.kind === 'app') && session.stopped) {
    const { by } = session.stopped
    // Archiving or deleting stopped it (Q-008, Q-038): read-only it says the conversation is kept, once the project is live again how to go on.
    // A helper restart or stop stopped it under Juan (C-HLP-11, C-HLP-10).
    const text =
      by === 'you'
        ? 'Stopped by you. The conversation is kept.'
        : by === 'helper-restart'
          ? 'Stopped because the background helper restarted. Respond to continue.'
          : by === 'helper-stop'
            ? 'Stopped when the background helper was stopped. Respond to continue.'
            : `Stopped when the project was ${by === 'archive' ? 'archived' : 'deleted'}. ${readOnly ? 'The conversation is kept.' : 'Respond to continue.'}`
    return (
      <p className="small rounded-md bg-surface-2 px-4 py-3 text-ink-2" role="status">
        {text}
      </p>
    )
  }
  if (!live || !session) return null
  return (
    <section
      ref={strip}
      tabIndex={-1}
      className="flex flex-col items-start gap-2 rounded-md bg-accent-soft px-4 py-3 text-accent-ink outline-none"
      aria-label={session.kind === 'background' ? 'Background run' : 'Claude is working'}
      onFocus={() => {
        holding.current = strip.current?.closest('[role="dialog"]') ?? null
      }}
      onBlur={(e) => {
        if (!strip.current?.contains(e.relatedTarget as Node | null) && e.relatedTarget) holding.current = null
      }}
    >
      <p className="small inline-flex items-start gap-1_5">
        <LiveDot tone="progress" className="mt-1" />
        {workingText(session, activity, now)}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {app ? <OpenConversation sessionId={app} /> : <OpenInClaude task={task} />}
        {(app || (session.kind === 'background' && session.pid !== undefined)) && (
          <Button
            variant="secondary"
            icon="stop"
            loading={stopping}
            {...gate}
            onClick={() => {
              setStopping(true)
              void stopClaude(task).finally(() => setStopping(false))
            }}
          >
            Stop
          </Button>
        )}
      </div>
    </section>
  )
}

/**
 * Why a background run ended with an error on its own, under the banner where a start failure shows (R-CL-24; TQ-006 A, assumed):
 * a run that did nothing went back to Pending, so it reads as a start that failed; one that had worked waits for Juan,
 * and one Juan moved by hand (Q-004) keeps its record under wording that does not ask him to respond.
 */
export function RunFailure({ task }: { task: Task }) {
  const failed = task.session?.failed
  if (!failed) return null
  const stopped = `Claude stopped with an error: ${failed.reason.replace(/\.$/, '')}.`
  const text = task.status === 'pending' ? `Couldn't start Claude: ${failed.reason}` : task.status === 'waiting' ? `${stopped} Respond to continue.` : stopped
  return (
    <p role="alert" className="caption text-danger">
      {text}
    </p>
  )
}

/** A project task with no conversation, not Done: the dashed card with Start in Claude and More options. */
export function NoConversation({ task, project }: { task: Task; project?: Project }) {
  const navigate = useNavigate()
  const canSave = useCanSave()
  const starting = useStartState().starting.has(task.id)
  const [more, setMore] = useState(false)
  const card = useRef<HTMLElement>(null)
  /** The drawer, once a start from More options is under way: the buttons that could take focus back go away with this card. */
  const startedIn = useRef<Element | null>(null)
  useEffect(
    () => () => {
      const drawer = startedIn.current
      // Don't open leaves Juan in the drawer, whose More options button is gone: its heading takes focus, never the page behind (QA16.04-01).
      if (drawer) requestAnimationFrame(() => drawer.isConnected && !drawer.contains(document.activeElement) && drawer.querySelector<HTMLElement>('h2')?.focus())
    },
    [],
  )
  const unreachable = canSave ? undefined : HELPER_UNREACHABLE
  return (
    <>
      <section ref={card} className="flex flex-col items-start gap-2 rounded-md border border-dashed border-line-control px-4 py-3" aria-label="Claude">
        <p className="caption text-muted">No Claude conversation yet. Start one and Claude gets this task&apos;s title and details; this card then follows it.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" icon="play" loading={starting} disabledReason={unreachable} onClick={() => void startClaude(task.id, { surface: 'drawer', navigate })}>
            Start in Claude
          </Button>
          <Button variant="ghost" disabled={!project} onClick={() => setMore(true)}>
            More options
          </Button>
        </div>
        <StartError task={task} />
      </section>
      {more && project && <MoreOptionsDialog task={task} project={project} onStart={() => void (startedIn.current = card.current?.closest('[role="dialog"]') ?? null)} onClose={() => setMore(false)} />}
    </>
  )
}
