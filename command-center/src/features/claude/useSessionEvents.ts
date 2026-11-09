import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { cache } from '../../data/cache.ts'
import type { Task } from '../../../shared/model.ts'
import { useOpenTask } from '../drawer/useOpenTask.ts'
import { listenForClaims, notifyQuestion } from '../notifications.ts'
import { questionCount, toast, toastStore } from '../toasts/useToast.ts'
import { openInClaude } from './respondClaude.ts'

/** Tasks in Waiting for you: the ones Home counts, so archived projects leave out. */
function waitingTasks(): Task[] {
  const active = new Set(cache.projects().active.map((p) => p.id))
  return cache.tasks().filter((t) => t.status === 'waiting' && (t.projectId === undefined || active.has(t.projectId)))
}

const isArchived = (task: Task) => task.projectId !== undefined && !cache.projects().active.some((p) => p.id === task.projectId)

const projectName = (task: Task) => (task.projectId === undefined ? undefined : cache.project(task.projectId)?.name)

/**
 * The toasts and the Windows notification for what Claude does while Juan is elsewhere (flows/answer-claude.md step 2, R-CL-25).
 * The server sends one `question` per ask and one `finished` per finish, never one per poll. The question toast then keeps its
 * count in step with the store as questions are answered (Toast.md). Nothing is raised for archived projects (Q-039).
 */
export function useSessionEvents() {
  const openTask = useOpenTask()
  const navigate = useNavigate()
  const latest = useRef({ openTask, navigate })
  useEffect(() => {
    latest.current = { openTask, navigate }
  })

  useEffect(() => {
    listenForClaims()

    /** What Respond does for one task: a desktop conversation is answered in the app, a background run in the drawer's reply box. */
    const respondTo = (task: Task) => {
      if (task.session?.kind === 'desktop') void openInClaude(task, cache.fields().settings?.openIn ?? 'desktop')
      else latest.current.openTask(task.id, { atReply: true })
    }

    /** The toast's Respond: that task when one waits, else Home at Waiting for you. */
    const respondToToast = () => {
      const waiting = waitingTasks()
      if (waiting.length === 1) respondTo(waiting[0]!)
      else void latest.current.navigate('/#waiting')
    }

    const tell = (askedAt?: number) => {
      const waiting = waitingTasks()
      // The event can be heard a moment before the change that made the task wait: a question always counts at least itself.
      const count = askedAt === undefined ? waiting.length : Math.max(waiting.length, 1)
      questionCount({ count, project: waiting.length === 1 ? projectName(waiting[0]!) : undefined, respond: respondToToast, askedAt })
    }

    const stopEvents = cache.onEvent((message) => {
      const { kind, taskId } = message
      if (typeof taskId !== 'string') return
      const task = cache.task(taskId)
      if (!task || isArchived(task)) return
      if (kind === 'question' && typeof message.askedAt === 'number') {
        tell(message.askedAt)
        notifyQuestion({ taskId, askedAt: message.askedAt, title: task.title, project: projectName(task) }, () => respondTo(task))
      } else if (kind === 'finished') {
        toast({ tone: 'success', text: `Claude finished “${task.title}”. It is ready for review.`, action: { label: 'Open', run: () => latest.current.openTask(taskId) } })
      }
    })

    // Answering a question, or archiving its project, changes the count the toast shows.
    const stopCache = cache.subscribe(() => {
      if (toastStore.getState().questions) tell()
    })
    return () => {
      stopEvents()
      stopCache()
    }
  }, [])
}
