import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { cache } from '../../data/cache.ts'
import type { Task } from '../../../shared/model.ts'
import { useOpenTask } from '../drawer/useOpenTask.ts'
import { listenForClaims, notifyQuestion } from '../notifications.ts'
import { questionCount, toast, toastStore } from '../toasts/useToast.ts'
import { waitingTasks } from '../../pages/homePanels.ts'
import { lookingAtNow } from '../session/noise.ts'
import { appSessionOf, respondTo } from './respondClaude.ts'
import { useOpenAppSession } from './useOpenAppSession.ts'

/** Tasks in Waiting for you: the ones Home counts, so archived projects leave out. */
const waitingNow = () => waitingTasks(cache.tasks(), cache.projects().active)

const isArchived = (task: Task) => task.projectId !== undefined && !cache.projects().active.some((p) => p.id === task.projectId)

const projectName = (task: Task) => (task.projectId === undefined ? undefined : cache.project(task.projectId)?.name)

/**
 * The toasts and the Windows notification for what Claude does while Juan is elsewhere (flows/answer-claude.md step 2, R-CL-25).
 * The server sends one `question` per ask and one `finished` per finish, never one per poll. The question toast then keeps its
 * count in step with the store as questions are answered (Toast.md). Nothing is raised for archived projects (Q-039).
 */
export function useSessionEvents() {
  const openTask = useOpenTask()
  const openApp = useOpenAppSession()
  const navigate = useNavigate()
  const latest = useRef({ openTask, openApp, navigate })
  useEffect(() => {
    latest.current = { openTask, openApp, navigate }
  })

  useEffect(() => {
    listenForClaims()

    const respond = (task: Task) => respondTo(task, cache.fields().settings?.openIn ?? 'desktop', latest.current.openTask, latest.current.openApp)

    /** The toast's Respond: that task when one waits, else Home at Waiting for you. */
    const respondToToast = () => {
      const waiting = waitingNow()
      if (waiting.length === 1) respond(waiting[0]!)
      else void latest.current.navigate('/#waiting')
    }

    const tell = (askedAt?: number) => {
      const waiting = waitingNow()
      // The event can be heard a moment before the change that made the task wait: a question always counts at least itself.
      const count = askedAt === undefined ? waiting.length : Math.max(waiting.length, 1)
      questionCount({ count, project: waiting.length === 1 ? projectName(waiting[0]!) : undefined, respond: respondToToast, askedAt })
    }

    const stopEvents = cache.onEvent((message) => {
      const { kind, taskId } = message
      if (typeof taskId !== 'string') return
      const task = cache.task(taskId)
      // A task whose project is missing from the cache counts as archived on purpose: no notification for it.
      if (!task || isArchived(task)) return
      // Juan is looking at that session's page in this window: its card is right there, and its status still changes (sessions.md rule 19).
      if (lookingAtNow(appSessionOf(task))) return
      if (kind === 'question' && typeof message.askedAt === 'number') {
        tell(message.askedAt)
        notifyQuestion({ taskId, askedAt: message.askedAt, title: task.title, project: projectName(task) }, () => respond(task))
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
