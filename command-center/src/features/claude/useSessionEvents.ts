import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { cache } from '../../data/cache.ts'
import { waitingForJuan, type WaitingItem } from '../../../shared/counts.ts'
import type { ClaudeSession, Task } from '../../../shared/model.ts'
import { useOpenTask } from '../drawer/useOpenTask.ts'
import { listenForClaims, notifyQuestion } from '../notifications.ts'
import type { Questions } from '../toasts/queue.ts'
import { questionCount, toast, toastStore } from '../toasts/useToast.ts'
import { lookingAtNow } from '../session/noise.ts'
import { appSessionOf, respondTo } from './respondClaude.ts'
import { useOpenAppSession } from './useOpenAppSession.ts'

/** What waits for Juan: the one rule Home counts with (T16.14), so tasks and sessions share one toast and archived projects leave out. */
const waitingNow = () => waitingForJuan({ projects: cache.projects().active, tasks: cache.tasks(), sessions: cache.sessions() })

const isArchived = (task: Task) => task.projectId !== undefined && !cache.projects().active.some((p) => p.id === task.projectId)

const projectName = (task: Task) => (task.projectId === undefined ? undefined : cache.project(task.projectId)?.name)

const sessionProjectId = (session: ClaudeSession) => (session.owner.kind === 'project' ? session.owner.projectId : undefined)

/** A session of an archived project, or of one the cache does not know, raises nothing (Q-039). */
const isSessionArchived = (session: ClaudeSession) => {
  const projectId = sessionProjectId(session)
  return projectId !== undefined && !cache.projects().active.some((p) => p.id === projectId)
}

const sessionProjectName = (session: ClaudeSession) => {
  const projectId = sessionProjectId(session)
  return projectId === undefined ? undefined : cache.project(projectId)?.name
}

/**
 * The toasts and the Windows notification for what Claude does while Juan is elsewhere (flows/answer-claude.md step 2, R-CL-25).
 * The server sends one `question` per ask and one `finished` per finish, never one per poll. The question toast then keeps its
 * count in step with the store as questions are answered (Toast.md). A project session or a general conversation asks the same way
 * as a task (Q-057 A) and shares the one toast; it has no `finished` toast, which names a task. Nothing is raised for archived projects (Q-039).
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

    const respondToItem = (item: WaitingItem) => (item.kind === 'task' ? respond(item.task) : latest.current.openApp(item.session.id))

    /** The toast's Respond: that one task or session when one waits, else Home at Waiting for you. */
    const respondToToast = () => {
      const { items } = waitingNow()
      if (items.length === 1) respondToItem(items[0]!)
      else void latest.current.navigate('/#waiting')
    }

    /** What the toast names when one item waits: C-TOAST-1 (project task), C-TOAST-2 (project session), C-TOAST-3 (general task or conversation). */
    const nameOf = (item: WaitingItem): Pick<Questions, 'project' | 'session' | 'title'> => {
      if (item.kind === 'task') {
        const project = projectName(item.task)
        return project ? { project } : { title: item.task.title }
      }
      const project = sessionProjectName(item.session)
      return project ? { project, session: item.session.title } : { title: item.session.title }
    }

    const tell = (askedAt?: number) => {
      const { items } = waitingNow()
      // The event can be heard a moment before the change that made the task wait: a question always counts at least itself.
      const count = askedAt === undefined ? items.length : Math.max(items.length, 1)
      const places = items.some((item) => item.kind === 'session')
      questionCount({ count, ...(items.length === 1 && nameOf(items[0]!)), ...(places && { places }), respond: respondToToast, askedAt })
    }

    /** A project session's or general conversation's question: the notification names the session, its project and the request's line. */
    const tellSession = (sessionId: string, askedAt: number) => {
      const session = cache.session(sessionId)
      if (!session || isSessionArchived(session) || lookingAtNow(sessionId)) return
      tell(askedAt)
      const project = sessionProjectName(session)
      notifyQuestion({ sessionId, askedAt, title: session.title, ...(project && { project }), ...(session.question && { line: session.question }) }, () => latest.current.openApp(sessionId))
    }

    const stopEvents = cache.onEvent((message) => {
      const { kind, taskId, sessionId } = message
      if (typeof taskId !== 'string') {
        if (kind === 'question' && typeof sessionId === 'string' && typeof message.askedAt === 'number') tellSession(sessionId, message.askedAt)
        return
      }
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
