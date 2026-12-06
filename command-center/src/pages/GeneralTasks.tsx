import { useState } from 'react'
import { useNow } from '../app/now.ts'
import { useToday } from '../app/today.ts'
import { useLane, useLoaded, useSessions } from '../data/cache.ts'
import { useLiveReadings } from '../data/live.ts'
import { Button } from '../ds/atoms/Button'
import { EmptyState } from '../ds/molecules/EmptyState'
import type { BoardLane } from '../ds/organisms/Board'
import { PageHeader } from '../ds/organisms/PageHeader'
import { DragBoard } from '../features/board/DragBoard.tsx'
import { useAddTaskDialog } from '../features/dialogs/useAddTaskDialog.ts'
import { useOpenTask } from '../features/drawer/useOpenTask.ts'
import { conversationTaskIds } from '../features/session/general.ts'
import { toast } from '../features/toasts/useToast.ts'
import { STATUS_LABEL } from '../../shared/status.ts'
import { cardLive, cardProps } from './boardCards.ts'

const LANES = ['pending', 'progress', 'done'] as const

/**
 * The tasks that belong to no project: three lanes with the same drag and drop as a project board
 * (product/screens/general-tasks.md). A task with a conversation has the Claude tag and Open conversation, and the live line
 * "Claude is replying…" while a reply is being written.
 */
export function GeneralTasks() {
  const { openAddTask } = useAddTaskDialog()
  const openTask = useOpenTask()
  const loaded = useLoaded()
  const liveEntries = useLiveReadings()
  const conversations = conversationTaskIds(useSessions())
  const now = useNow()
  const today = new Date(`${useToday()}T00:00:00`)
  const [showOlder, setShowOlder] = useState(false)
  const lanes = {
    pending: useLane('general', 'pending'),
    progress: useLane('general', 'progress'),
    done: useLane('general', 'done', { showOlder }),
  }
  const older = useLane('general', 'done', { showOlder: true }).length - useLane('general', 'done').length

  const columns: BoardLane[] = LANES.map((status) => ({
    status,
    tasks: lanes[status].map((task) => {
      const { state: _state, ...live } = cardLive(task, liveEntries.get(task.id)?.entry, now)
      return { ...cardProps(task, today), ...((task.chat || conversations.has(task.id)) && { claude: true, action: 'open' as const }), ...live }
    }),
    ...(status === 'done' && { olderCount: older, olderOpen: showOlder, onShowOlder: () => setShowOlder((v) => !v) }),
  }))
  const add = () => openAddTask({ projectId: null })
  const empty = loaded && LANES.every((status) => lanes[status].length === 0) && older === 0

  return (
    <>
      <PageHeader
        title="General tasks"
        meta="Things that don't belong to a project. Talk any of them through with Claude; the conversation is saved with the task."
        actions={
          <Button variant="primary" icon="plus" onClick={add}>
            Add task
          </Button>
        }
      />
      <div className="flex flex-col gap-3">
        <p className="caption text-muted">Drag cards to reorder or move them</p>
        {/* Cards and the empty state are h3: this keeps the outline h1, h2, h3. */}
        <h2 className="cc-sr">Tasks</h2>
        <DragBoard
          scope="general"
          columns={columns}
          onOpenTask={(task) => task.id && openTask(task.id)}
          onTaskAction={(task) => task.id && openTask(task.id, { atConversation: true })}
          onMoved={(task, status) => toast({ tone: 'info', text: `Moved “${task.title}” to ${STATUS_LABEL[status]}` })}
          loading={!loaded}
          onAdd={add}
          addLabel="Add task to General tasks"
          empty={empty && <EmptyState compact title="No general tasks yet" action="Add task" onAction={add}>Things that don't belong to a project.</EmptyState>}
        />
      </div>
    </>
  )
}
