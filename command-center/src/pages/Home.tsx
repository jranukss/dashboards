import { useEffect, useRef, useState } from 'react'
import type { Project } from '../../shared/model.ts'
import { STATUSES } from '../../shared/status.ts'
import { useMinuteClock } from '../app/now.ts'
import { useMachineReport } from '../app/useMachineReport.ts'
import { useCounts, useLane, useLoaded, useProjects } from '../data/cache.ts'
import { Button } from '../ds/atoms/Button'
import { LiveDot } from '../ds/atoms/LiveDot'
import { Skeleton } from '../ds/atoms/Skeleton'
import { CommandTrigger } from '../ds/molecules/CommandTrigger'
import { EmptyState } from '../ds/molecules/EmptyState'
import { StatTile } from '../ds/molecules/StatTile'
import { PageHeader } from '../ds/organisms/PageHeader'
import { ProjectCard } from '../ds/organisms/ProjectCard'
import { useCommandBar } from '../features/command/useCommandBar.ts'
import { useAddTaskDialog } from '../features/dialogs/useAddTaskDialog.ts'
import { useNewProjectDialog } from '../features/dialogs/useNewProjectDialog.ts'
import { HooksNotice } from '../features/hooks/HooksNotice.tsx'
import { AgendaSection } from './HomeAgenda.tsx'
import { WaitingPanel, WorkingPanel } from './HomePanels.tsx'
import { useAgenda } from './useAgenda.ts'
import { useWaiting } from './useWaiting.ts'
import { clock, dateLine, greeting, lastTwoFolders, questionsText } from './homeView.ts'

const TILES = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,132px),1fr))] gap-4'
const CARDS = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] items-start gap-4'

/** True once `value` has gone up while the page was open: the Waiting dots pulse then, and are steady on a plain load (Q-048, Q-051). */
function useRose(value: number, ready: boolean): boolean {
  const before = useRef<number>(undefined)
  const [rose, setRose] = useState(false)
  useEffect(() => {
    if (!ready) return
    if (before.current !== undefined && value > before.current) setRose(true)
    before.current = value
  }, [value, ready])
  return rose
}

/** One project's card, counted by the same selectors as the tiles. */
function ProjectCardContainer({ project }: { project: Project }) {
  const counts = useCounts({ projectId: project.id })
  // Done tasks older than 7 days are not in the counts but still mean "All done" and not "No tasks yet" (Q-028).
  const everDone = useLane({ projectId: project.id }, 'done', { showOlder: true })
  return (
    <ProjectCard
      name={project.name}
      color={project.color}
      path={lastTwoFolders(project.folder)}
      fullPath={project.folder}
      href={`/projects/${project.id}`}
      counts={counts}
      hadTasks={everDone.length > 0}
    />
  )
}

/**
 * Home (product/screens/home.md): the date and greeting, how many questions wait, the command trigger, every task by
 * status and every project, and the Waiting, agenda and Claude-working panels. The next-meeting text follows the questions
 * in the header's meta line.
 */
export function Home() {
  const now = useMinuteClock()
  const loaded = useLoaded()
  const counts = useCounts('all')
  const { active } = useProjects()
  const { openAddTask } = useAddTaskDialog()
  const { openCommandBar } = useCommandBar()
  const newProject = useNewProjectDialog()
  const report = useMachineReport()
  const cli = report?.rows.find((r) => r.id === 'claude-cli')
  const waiting = useWaiting().count
  const pulse = useRose(waiting, loaded)
  const agenda = useAgenda()

  return (
    <>
      <HooksNotice />
      <PageHeader
        size="xl"
        eyebrow={
          <>
            {dateLine(now)} <span className="mono-sm">{clock(now)}</span>
          </>
        }
        title={greeting(now)}
        meta={
          !loaded ? (
            <Skeleton width={200} height={14} />
          ) : (
            <>
              {waiting > 0 && <LiveDot tone="waiting" pulse={pulse} />}
              <span>{questionsText(waiting)}</span>
              {agenda.headline && (
                <span>
                  <span aria-hidden="true">·</span> {agenda.headline}
                </span>
              )}
            </>
          )
        }
        actions={
          <Button variant="primary" icon="plus" onClick={() => openAddTask()}>
            Add task
          </Button>
        }
      />
      <CommandTrigger
        placeholder={active[0] && `Tell Claude what to do: “add a task to ${active[0].name}: hook up calendar, due Friday”`}
        onClick={openCommandBar}
        disabled={cli !== undefined && cli.state !== 'found'}
        disabledReason="Claude CLI not found"
      />
      <div className="cc-home">
        <WaitingPanel pulse={pulse} />
        <div className="cc-home__side">
          <AgendaSection agenda={agenda} />
          <WorkingPanel />
        </div>
        <section aria-labelledby="home-tasks" aria-busy={!loaded} className="flex flex-col gap-4">
          <div>
            <h2 id="home-tasks" className="heading">All tasks</h2>
            <p className="small text-muted">Across every project and general tasks</p>
          </div>
          <div className={TILES}>
            {STATUSES.map((status) => (
              <StatTile
                key={status}
                status={status}
                count={counts[status]}
                loading={!loaded}
                pulse={status === 'waiting' ? pulse : undefined}
                label={status === 'done' ? 'Done · 7 days' : undefined}
                srLabel={status === 'done' ? 'Done in the last 7 days' : undefined}
              />
            ))}
          </div>
        </section>
        <section aria-labelledby="home-projects" aria-busy={!loaded} className="flex flex-col gap-4">
          <div>
            <h2 id="home-projects" className="heading">Projects</h2>
            <p className="small text-muted">Bars show tasks by status</p>
          </div>
          {!loaded ? (
            <div className={CARDS}>
              {[0, 1, 2].map((i) => (
                <ProjectCard key={i} name="" loading />
              ))}
            </div>
          ) : active.length === 0 ? (
            <EmptyState headingLevel={3} title="No projects yet" action="New project" onAction={newProject.open}>
              Projects appear here when Claude works in a folder, or add one now.
            </EmptyState>
          ) : (
            <div className={CARDS}>
              {active.map((p) => (
                <ProjectCardContainer key={p.id} project={p} />
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  )
}
