import { useEffect, useRef, useState } from 'react'
import { duration } from '../../../shared/dates.ts'
import type { Project, Task } from '../../../shared/model.ts'
import { useNow } from '../../app/now.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { Button } from '../../ds/atoms/Button'
import { Icon } from '../../ds/atoms/Icon'
import { LAUNCH_WAIT_MS, launchTryAgainAt, pendingLaunch } from '../../pages/boardCards.ts'
import { MoreOptionsDialog } from '../dialogs/MoreOptionsDialog.tsx'
import { retryClaude, startClaude, stopClaude, useStartState } from '../claude/startClaude.ts'

/** The task whose Start in Claude was pressed in the drawer: its button goes away, so the banner that replaces it takes focus. */
let focusBannerOf: string | undefined
/** The task whose background run was started from More options: the strip that replaces the dashed card takes focus. */
let focusRunOf: string | undefined

/** Inline under the banner (or the dashed card) when a start failed: the task is as it was. */
function StartError({ task }: { task: Task }) {
  const failed = useStartState().errors.get(task.id)
  return failed === undefined ? null : (
    <p role="alert" className="caption text-danger">
      Couldn&apos;t start Claude: {failed}
    </p>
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
  const canSave = useCanSave()
  const starting = useStartState().starting.has(task.id)
  const banner = useRef<HTMLElement>(null)
  const shown = launch !== undefined
  useEffect(() => {
    if (!shown || focusBannerOf !== task.id) return
    focusBannerOf = undefined
    banner.current?.focus()
  }, [shown, task.id])
  if (!launch) return null
  const waited = now - launch.at
  const stalled = waited >= LAUNCH_WAIT_MS
  const ago = duration(waited, now)

  return (
    <section ref={banner} tabIndex={-1} className="flex flex-col items-start gap-2 rounded-md bg-surface-2 px-4 py-3 outline-none" aria-label="Claude launch">
      <p className="small inline-flex items-center gap-1_5 text-ink-2">
        <Icon name="clock" size={14} />
        {stalled ? `Opened in Claude desktop ${ago === 'now' ? 'just now' : `${ago} ago`}.` : 'Opened in Claude desktop · confirm the folder and press send'}
      </p>
      {stalled && (
        <>
          <p className="caption text-muted">Not started yet? Press send in Claude desktop, or try again. Moving this task out of In progress cancels it.</p>
          <Button variant="secondary" icon="refresh" loading={starting} disabled={!canSave} title={canSave ? undefined : CANNOT_SAVE_REASON} onClick={() => void retryClaude(task.id)}>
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
    <p className="small rounded-md bg-surface-2 px-4 py-3 text-ink-2" role="status">
      Still running in the Claude desktop app.
    </p>
  )
}

/**
 * A background run of this task: Stop while it is alive (R-CL-34), and "Stopped by you" once it was. The full live banner,
 * with the activity line and Open a copy, is T07.07's; this is the part that lets Juan end a run.
 */
export function BackgroundRun({ task, readOnly }: { task: Task; readOnly: boolean }) {
  const canSave = useCanSave()
  const [stopping, setStopping] = useState(false)
  const strip = useRef<HTMLElement>(null)
  const session = task.session
  const live = session?.kind === 'background' && session.pid !== undefined && !session.stopped && !readOnly
  /** Focus is in the strip, and the drawer it is in, so that it can be given back when the strip goes away. */
  const holding = useRef<Element | null>(null)
  useEffect(() => {
    if (live) {
      if (focusRunOf !== task.id) return
      focusRunOf = undefined
      strip.current?.focus()
      return
    }
    // The strip went away (Stop, or the run ended) while it had focus: the drawer's heading, which it also takes on open, not the page.
    const drawer = holding.current
    holding.current = null
    if (drawer && (!document.activeElement || document.activeElement === document.body)) drawer.querySelector<HTMLElement>('h2')?.focus()
  }, [live, task.id])
  if (session?.kind !== 'background') return null
  if (session.stopped) {
    const { by } = session.stopped
    // Archiving or deleting stopped it (Q-008, Q-038): read-only it says the conversation is kept, once the project is live again how to go on.
    const text = by === 'you' ? 'Stopped by you. The conversation is kept.' : `Stopped when the project was ${by === 'archive' ? 'archived' : 'deleted'}. ${readOnly ? 'The conversation is kept.' : 'Respond to continue.'}`
    return (
      <p className="small rounded-md bg-surface-2 px-4 py-3 text-ink-2" role="status">
        {text}
      </p>
    )
  }
  if (session.pid === undefined) return null
  if (readOnly) {
    // Archiving could not stop it (flows/archive-and-unarchive.md, Failures): no Stop here, the project is read-only.
    return (
      <p className="small rounded-md bg-surface-2 px-4 py-3 text-ink-2" role="status">
        Still running in the background. It could not be stopped when the project was archived.
      </p>
    )
  }
  return (
    <section
      ref={strip}
      tabIndex={-1}
      className="flex flex-col items-start gap-2 rounded-md bg-surface-2 px-4 py-3 outline-none"
      aria-label="Background run"
      onFocus={() => {
        holding.current = strip.current?.closest('[role="dialog"]') ?? null
      }}
      onBlur={(e) => {
        if (!strip.current?.contains(e.relatedTarget as Node | null) && e.relatedTarget) holding.current = null
      }}
    >
      <p className="small inline-flex items-center gap-1_5 text-ink-2">
        <Icon name="clock" size={14} />
        Claude is working in the background.
      </p>
      <Button
        variant="secondary"
        icon="stop"
        loading={stopping}
        disabled={!canSave}
        title={canSave ? undefined : CANNOT_SAVE_REASON}
        onClick={() => {
          setStopping(true)
          void stopClaude(task.id).finally(() => setStopping(false))
        }}
      >
        Stop
      </Button>
    </section>
  )
}

/** A project task with no conversation, not Done: the dashed card with Start in Claude and More options. */
export function NoConversation({ task, project }: { task: Task; project?: Project }) {
  const canSave = useCanSave()
  const starting = useStartState().starting.has(task.id)
  const [more, setMore] = useState(false)
  return (
    <>
      <section className="flex flex-col items-start gap-2 rounded-md border border-dashed border-line-control px-4 py-3" aria-label="Claude">
        <p className="caption text-muted">No Claude conversation yet. Start one and Claude gets this task&apos;s title and details; this card then follows it.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" icon="play" loading={starting} disabled={!canSave} title={canSave ? undefined : CANNOT_SAVE_REASON} onClick={() => {
              focusBannerOf = task.id
              void startClaude(task.id).then((started) => {
                if (!started && focusBannerOf === task.id) focusBannerOf = undefined
              })
            }}>
            Start in Claude
          </Button>
          <Button variant="ghost" disabled={!project} onClick={() => setMore(true)}>
            More options
          </Button>
        </div>
        <StartError task={task} />
      </section>
      {more && project && <MoreOptionsDialog
          task={task}
          project={project}
          onStarting={(where) => {
            focusBannerOf = where === 'desktop' ? task.id : undefined
            focusRunOf = where === 'background' ? task.id : undefined
          }}
          onClose={() => setMore(false)}
        />}
    </>
  )
}
