import { useEffect, useRef } from 'react'
import { duration } from '../../../shared/dates.ts'
import type { Task } from '../../../shared/model.ts'
import { useNow } from '../../app/now.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { Button } from '../../ds/atoms/Button'
import { Icon } from '../../ds/atoms/Icon'
import { LAUNCH_WAIT_MS, launchTryAgainAt, pendingLaunch } from '../../pages/boardCards.ts'
import { retryClaude, startClaude, useStartState } from '../claude/startClaude.ts'

/** The task whose Start in Claude was pressed in the drawer: its button goes away, so the banner that replaces it takes focus. */
let focusBannerOf: string | undefined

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

/** A project task with no conversation, not Done: the dashed card with Start in Claude (More options arrives with T07.05). */
export function NoConversation({ task }: { task: Task }) {
  const canSave = useCanSave()
  const starting = useStartState().starting.has(task.id)
  return (
    <section className="flex flex-col items-start gap-2 rounded-md border border-dashed border-line-control px-4 py-3" aria-label="Claude">
      <p className="caption text-muted">No Claude conversation yet. Start one and Claude gets this task&apos;s title and details; this card then follows it.</p>
      <Button variant="primary" icon="play" loading={starting} disabled={!canSave} title={canSave ? undefined : CANNOT_SAVE_REASON} onClick={() => {
          focusBannerOf = task.id
          void startClaude(task.id).then((started) => {
            if (!started && focusBannerOf === task.id) focusBannerOf = undefined
          })
        }}>
        Start in Claude
      </Button>
      <StartError task={task} />
    </section>
  )
}
