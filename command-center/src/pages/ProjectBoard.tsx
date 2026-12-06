import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useNow } from '../app/now.ts'
import { useToday } from '../app/today.ts'
import { useCounts, useFields, useLane, useLoaded, useOpenCounts, useProject, useSessions } from '../data/cache.ts'
import { useFolderFacts } from '../data/claudeMd.ts'
import { useLiveReadings } from '../data/live.ts'
import { useCanSave } from '../data/useCanSave.ts'
import { useLiveChange } from '../data/useLiveChange.ts'
import { Skeleton } from '../ds/atoms/Skeleton'
import { EmptyState } from '../ds/molecules/EmptyState'
import { StatusBar } from '../ds/molecules/StatusBar'
import type { BoardLane } from '../ds/organisms/Board'
import { useAddTaskDialog } from '../features/dialogs/useAddTaskDialog.ts'
import { appSessionOf, openInClaude } from '../features/claude/respondClaude.ts'
import { useOpenAppSession, useOpenConversation } from '../features/claude/useOpenAppSession.ts'
import { retryClaude, startClaude, useStartState } from '../features/claude/startClaude.ts'
import { useOpenTask } from '../features/drawer/useOpenTask.ts'
import { DragBoard } from '../features/board/DragBoard.tsx'
import { toast } from '../features/toasts/useToast.ts'
import { STATUS_LABEL } from '../../shared/status.ts'
import { conversationTaskIds } from '../features/session/general.ts'
import { boardSummary, cardAction, cardLive, cardProps, launchTryAgainAt } from './boardCards.ts'
import { Placeholder } from './Placeholder.tsx'
import { ProjectHeader } from './ProjectHeader.tsx'
import { ProjectTabs } from './ProjectTabs.tsx'

/**
 * A project's board: header, status bar, tabs and the five lanes (product/screens/project-board.md).
 * A card opens the task drawer. An archived project's board is read-only (archived-project.md): no grips, actions or Add task.
 */
export function ProjectBoard() {
  const { id = '' } = useParams()
  const { openAddTask } = useAddTaskDialog()
  const openTask = useOpenTask()
  const openApp = useOpenAppSession()
  const openConversation = useOpenConversation()
  const navigate = useNavigate()
  const loaded = useLoaded()
  const project = useProject(id)
  const { facts } = useFolderFacts(project?.id)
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
  const liveEntries = useLiveReadings()
  const conversations = conversationTaskIds(useSessions())
  const canSave = useCanSave()
  const openIn = useFields().settings?.openIn ?? 'desktop'
  const startState = useStartState()
  const tasks = Object.values(lanes).flat()
  const now = useNow(tasks.flatMap((task) => launchTryAgainAt(task) ?? []))
  /** The card whose Start in Claude was pressed: its button goes away when the card moves, so its title button takes focus there. */
  const refocus = useRef<string>(undefined)
  useEffect(() => {
    const id = refocus.current
    if (id === undefined || !tasks.some((t) => t.id === id && t.session)) return
    refocus.current = undefined
    document.querySelector<HTMLElement>(`[data-task-id="${CSS.escape(id)}"] .cc-task__open`)?.focus()
  })
  const ready = loaded && project !== undefined
  const archived = project?.closedAt !== undefined
  const lives = Object.fromEntries(tasks.map((task) => [task.id, cardLive(task, liveEntries.get(task.id)?.entry, now, archived)] as const))
  const pulsing = useLiveChange(
    id,
    ready ? Object.fromEntries(Object.entries(lives).map(([taskId, { state }]) => [taskId, { state, seeded: liveEntries.get(taskId)?.seeded }])) : undefined,
  )

  if (loaded && !project) return <Placeholder title="Project not found" note="This project is not here any more." />

  const context = `/projects/${id}/context`
  const columns: BoardLane[] = (['pending', 'progress', 'waiting', 'review', 'done'] as const).map((status) => ({
    status,
    tasks: lanes[status].map((task) => {
      const { state: _state, ...live } = lives[task.id]
      return {
        ...cardProps(task, today),
        ...cardAction(task, now),
        ...(conversations.has(task.id) && { claude: true, action: 'open' as const }),
        ...live,
        ...(startState.starting.has(task.id) && { actionLoading: true }),
        ...(pulsing.has(task.id) && { livePulse: true }),
      }
    }),
    ...(status === 'done' && { olderCount: older, olderOpen: showOlder, onShowOlder: () => setShowOlder((v) => !v) }),
  }))
  const add = () => openAddTask({ projectId: id })
  const empty = ready && open === 0 && Object.values(lanes).every((l) => l.length === 0) && older === 0

  return (
    <>
      <ProjectHeader project={project} facts={facts} claudeHref={context} changeFolderHref={context} />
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
        <ProjectTabs id={id} active="board" count={open} ready={ready} />
        <p className="caption text-muted">{archived ? 'Read-only while the project is archived' : 'Drag cards to reorder or move them · tasks with a Claude conversation move on their own'}</p>
        {/* Cards and the empty state are h3: this keeps the outline h1, h2, h3. */}
        <h2 className="cc-sr">Tasks</h2>
        <DragBoard
          scope={scope}
          columns={columns}
          onOpenTask={(task) => task.id && openTask(task.id)}
          onTaskAction={(task) => {
            if (!task.id) return
            if (task.action === 'start' || task.action === 'retry') {
              if (!canSave) return
              if (task.action === 'retry') return void retryClaude(task.id)
              const id = task.id
              refocus.current = id
              void startClaude(id, { navigate }).then((started) => {
                if (!started && refocus.current === id) refocus.current = undefined
              })
            } else if (task.action === 'respond' && !canSave) {
              return
            } else {
              // A desktop conversation is answered and read in the desktop app; a background run in the drawer (flows/answer-claude.md).
              const target = tasks.find((t) => t.id === task.id)
              const app = target && appSessionOf(target)
              if (app) (task.action === 'respond' ? openApp : openConversation)(app)
              else if (target?.session?.kind === 'desktop') void openInClaude(target, openIn)
              else if (task.action === 'respond') openTask(task.id, { atReply: true })
              else openTask(task.id, { atConversation: true })
            }
          }}
          onMoved={(task, status) => toast({ tone: 'info', text: `Moved “${task.title}” to ${STATUS_LABEL[status]}` })}
          readOnly={archived}
          loading={!ready}
          onAdd={add}
          addLabel={`Add task to ${project?.name ?? 'project'}`}
          empty={empty && <EmptyState compact title={`No tasks in ${project?.name} yet`} action="Add task" onAction={add} />}
        />
      </div>
    </>
  )
}
