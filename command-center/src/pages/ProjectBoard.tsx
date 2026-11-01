import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useToday } from '../app/today.ts'
import { useCounts, useLane, useLoaded, useOpenCounts, useProject } from '../data/cache.ts'
import { useFolderFacts } from '../data/claudeMd.ts'
import { Button } from '../ds/atoms/Button'
import { Skeleton } from '../ds/atoms/Skeleton'
import { Tag } from '../ds/atoms/Tag'
import { EmptyState } from '../ds/molecules/EmptyState'
import { StatusBar } from '../ds/molecules/StatusBar'
import { Tabs } from '../ds/molecules/Tabs'
import { Banner } from '../ds/organisms/Banner'
import type { BoardLane } from '../ds/organisms/Board'
import { PageHeader } from '../ds/organisms/PageHeader'
import { DragBoard } from '../features/board/DragBoard.tsx'
import { toast } from '../features/toasts/useToast.ts'
import { STATUS_LABEL } from '../../shared/status.ts'
import { boardSummary, cardProps } from './boardCards.ts'
import { Placeholder } from './Placeholder.tsx'

/**
 * A project's board: header, status bar, tabs and the five lanes (product/screens/project-board.md).
 * The drawer, Add task, Archive and the card actions come with their own tickets, so those controls do nothing yet.
 */
export function ProjectBoard() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const loaded = useLoaded()
  const project = useProject(id)
  const facts = useFolderFacts(project?.id)
  const today = new Date(`${useToday()}T00:00:00`)
  const [showOlder, setShowOlder] = useState(false)
  const scope = { projectId: id }
  const lanes = {
    pending: useLane(scope, 'pending'),
    progress: useLane(scope, 'progress'),
    waiting: useLane(scope, 'waiting'),
    review: useLane(scope, 'review'),
    done: useLane(scope, 'done', { showOlder }),
  }
  const older = useLane(scope, 'done', { showOlder: true }).length - useLane(scope, 'done').length
  const counts = useCounts(scope)
  const open = useOpenCounts().byProject[id] ?? 0

  if (loaded && !project) return <Placeholder title="Project not found" note="This project is not here any more." />

  const context = `/projects/${id}/context`
  const ready = loaded && project !== undefined
  const columns: BoardLane[] = (['pending', 'progress', 'waiting', 'review', 'done'] as const).map((status) => ({
    status,
    tasks: lanes[status].map((task) => cardProps(task, today)),
    ...(status === 'done' && { olderCount: older, olderOpen: showOlder, onShowOlder: () => setShowOlder((v) => !v) }),
  }))
  const empty = ready && open === 0 && Object.values(lanes).every((l) => l.length === 0) && older === 0

  return (
    <>
      {facts?.folderMissing && (
        <Banner tone="warning" action={<Button size="sm" onClick={() => navigate(context)}>Change folder</Button>}>
          This project's folder isn't on this machine any more: {project?.folder}.
        </Banner>
      )}
      <PageHeader
        crumbs={[{ label: 'Home', href: '/' }, { label: 'Projects' }]}
        title={project?.name ?? 'Project'}
        color={project?.color}
        meta={
          project && (
            <>
              <span className="mono-sm cc-head__path" title={project.folder}>{project.folder}</span>
              {facts && (
                <a href={context} className="cc-focus" aria-label={facts.exists ? 'CLAUDE.md, open in Context' : 'Create CLAUDE.md'}>
                  <Tag tone="outline" mono icon={facts.exists ? undefined : 'plus'}>CLAUDE.md</Tag>
                </a>
              )}
            </>
          )
        }
        actions={
          <>
            <Button variant="primary" icon="plus">Add task</Button>
            <Button icon="archive">Archive project</Button>
          </>
        }
      />
      <div className="flex flex-col gap-2" aria-busy={!ready}>
        {ready ? (
          <>
            <StatusBar counts={counts} size="lg" />
            <p className="small text-ink-2">{boardSummary(counts)}</p>
          </>
        ) : (
          <Skeleton height={12} />
        )}
      </div>
      <div className="flex flex-col gap-3">
        <Tabs
          label="Project sections"
          active="board"
          tabs={[
            { id: 'board', label: 'Board', count: ready ? open : undefined, href: `/projects/${id}` },
            { id: 'context', label: 'Context', href: context },
          ]}
        />
        <p className="caption text-muted">Drag cards to reorder or move them · tasks with a Claude conversation move on their own</p>
        {/* Cards and the empty state are h3: this keeps the outline h1, h2, h3. */}
        <h2 className="cc-sr">Tasks</h2>
        <DragBoard
          scope={scope}
          columns={columns}
          onMoved={(task, status) => toast({ tone: 'info', text: `Moved “${task.title}” to ${STATUS_LABEL[status]}` })}
          readOnly={project?.closedAt !== undefined}
          loading={!ready}
          // The lane headers would read 00 while the cards are still skeletons (Tailwind turns a bare _ into a space, hence the escapes).
          className={!ready ? String.raw`[&_.cc-lane\_\_count]:invisible` : undefined}
          addLabel={`Add task to ${project?.name ?? 'project'}`}
          empty={empty && <EmptyState compact title={`No tasks in ${project?.name} yet`} action="Add task" />}
        />
      </div>
    </>
  )
}
