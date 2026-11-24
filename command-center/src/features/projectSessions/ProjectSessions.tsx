import { useState } from 'react'
import { useNavigate } from 'react-router'
import type { Project } from '../../../shared/model.ts'
import { sessionsByOwner } from '../../../shared/sessions.ts'
import { useNow } from '../../app/now.ts'
import { useSessions } from '../../data/cache.ts'
import { Button } from '../../ds/atoms/Button'
import { LiveDot } from '../../ds/atoms/LiveDot'
import { Skeleton } from '../../ds/atoms/Skeleton'
import { EmptyState } from '../../ds/molecules/EmptyState'
import { SessionRow } from '../../ds/molecules/SessionRow'
import { Banner } from '../../ds/organisms/Banner'
import { checkNewSession, newSessionPath } from './newSession.ts'
import { lastActiveText, orderSessions, rowLine, rowState, SHOWN, summaryLine, waitingCount } from './sessionList.ts'

/**
 * A project's Claude sessions tab (handoff/v2/screens/session-lists.md): the line of what waits and works, New session, and the
 * project's own sessions in the order that puts what needs Juan first. Sessions of tasks are reached from their cards. An archived
 * project's list is read-only: no New session, and the rows still open.
 */
export function ProjectSessions({ project, ready }: { project: Project | undefined; ready: boolean }) {
  const navigate = useNavigate()
  const now = useNow()
  const all = useSessions()
  const [showOlder, setShowOlder] = useState(false)
  const [checking, setChecking] = useState(false)
  const [folderError, setFolderError] = useState<string>()
  const archived = project?.closedAt !== undefined
  const mine = project ? orderSessions(sessionsByOwner(all, { kind: 'project', projectId: project.id })) : []
  const listed = showOlder ? mine : mine.slice(0, SHOWN)
  const older = mine.length - SHOWN
  const summary = summaryLine(mine)

  async function start() {
    if (!project || checking) return
    setChecking(true)
    setFolderError(undefined)
    const checked = await checkNewSession(project)
    setChecking(false)
    if (checked.ok) navigate(newSessionPath(project.id))
    else setFolderError(checked.error)
  }

  const newSession = (
    <Button variant="primary" icon="plus" loading={checking} onClick={() => void start()}>
      New session
    </Button>
  )

  return (
    <div className="flex flex-col gap-4">
      {folderError && (
        <Banner
          tone="warning"
          action={
            <Button size="sm" onClick={() => navigate(`/projects/${project?.id}/context`)}>
              Change folder
            </Button>
          }
        >
          {folderError}
        </Banner>
      )}
      {ready && !archived && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {summary ? (
            <p className="small flex items-center gap-2 text-ink-2">
              <LiveDot tone={waitingCount(mine) ? 'waiting' : 'progress'} />
              {summary}
            </p>
          ) : (
            <span />
          )}
          {mine.length > 0 && newSession}
        </div>
      )}
      <section className="cc-card cc-panel" aria-labelledby="project-sessions" aria-busy={!ready}>
        <div className="cc-panel__head">
          <h2 id="project-sessions" className="cc-panel__title heading">
            Claude sessions
          </h2>
        </div>
        {!ready ? (
          <ul className="cc-srow-list" aria-label="Loading sessions">
            {[0, 1, 2].map((i) => (
              <li key={i} className="cc-srow">
                <Skeleton lines={2} />
              </li>
            ))}
          </ul>
        ) : mine.length === 0 ? (
          <EmptyState compact title="No Claude sessions in this project yet." icon="chat" headingLevel={3} action={archived ? undefined : 'New session'} onAction={() => void start()}>
            Start one to ask Claude about this folder without making a task.
          </EmptyState>
        ) : (
          <>
            <ul className="cc-srow-list">
              {listed.map((session) => (
                <li key={session.id}>
                  <SessionRow
                    title={session.title}
                    state={rowState(session)}
                    view={session.view}
                    owner={project && { label: project.name, color: project.color }}
                    line={rowLine(session)}
                    time={lastActiveText(session, now)}
                    href={`/sessions/${encodeURIComponent(session.id)}`}
                  />
                </li>
              ))}
            </ul>
            {older > 0 && (
              <Button variant="ghost" icon={showOlder ? 'chevronDown' : 'chevron'} aria-expanded={showOlder} onClick={() => setShowOlder((v) => !v)}>
                {showOlder ? 'Hide older' : 'Show older'} ({older})
              </Button>
            )}
          </>
        )}
      </section>
    </div>
  )
}
