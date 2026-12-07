import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { sessionsByOwner } from '../../../shared/sessions.ts'
import { useConnection, useLoaded, useProject, useTask, cache } from '../../data/cache.ts'
import { openProjectFolder } from '../../data/api.ts'
import { createSession } from '../../data/sessions.ts'
import { Button } from '../../ds/atoms/Button'
import { EmptyState } from '../../ds/molecules/EmptyState'
import { SessionNote } from '../../ds/molecules/SessionNote'
import { Composer } from '../../ds/organisms/Composer'
import { SessionHeader } from '../../ds/organisms/SessionHeader'
import { SessionLog } from '../../ds/organisms/SessionLog'
import { folderGoneText } from '../projectSessions/newSession.ts'
import { toast } from '../toasts/useToast.ts'
import { readDraft, writeDraft } from './drafts.ts'
import { headerMenuItems } from './headerMenu.ts'
import { firstMessage, GENERAL_CRUMB, GENERAL_NO_FOLDER, READ_ONLY } from './general.ts'
import { describeFocus, restoreFocus } from './restoreFocus.ts'

const INPUT_ID = 'cc-session-input'
const ARCHIVED = 'This project is archived. Unarchive it to continue.'
const TERMINAL_LATER = { terminal: 'Comes with the terminal view' }

/** `/conversations/new`: the empty page of a free-standing conversation (T16.12). */
export const NewConversationRoute = () => <NewSessionPage projectId={null} />

/** `/sessions/new?project=<id>`: the empty session page of a project; `?for=<task id>`: that of a general task's conversation (not `task`: that opens the task's drawer). Rebuilt when either changes. */
export function NewSessionRoute() {
  const [params] = useSearchParams()
  const taskId = params.get('for')
  if (taskId !== null) return <NewTaskConversationPage key={taskId} taskId={taskId} />
  const projectId = params.get('project') ?? ''
  return <NewSessionPage key={projectId} projectId={projectId} />
}

/** The empty page of a general task's conversation (T18.02): its title and details are in the box once the task is known, to edit before sending. */
function NewTaskConversationPage({ taskId }: { taskId: string }) {
  const navigate = useNavigate()
  const loaded = useLoaded()
  const task = useTask(taskId)
  // A page opened for a task that already has its conversation goes to it (BUG-120). Decided once, when the data arrives: a conversation that appears while the page is open is the other tab's win and is reported by the send.
  useEffect(() => {
    if (!loaded) return
    const existing = sessionsByOwner(cache.sessions(), { kind: 'task', taskId })[0]
    if (existing) navigate(`/sessions/${encodeURIComponent(existing.id)}`, { replace: true })
  }, [loaded, taskId, navigate])
  if (!loaded) return <NewSessionPage key="loading" projectId={null} taskId={taskId} />
  if (!task || task.projectId !== undefined)
    return (
      <EmptyState title="That task isn't here any more" icon="chat" headingLevel={2} action="Back to General tasks" actionIcon="home" onAction={() => navigate('/general')}>
        It may have been deleted or moved, or the address is wrong.
      </EmptyState>
    )
  return <NewSessionPage key="ready" projectId={null} taskId={taskId} initial={firstMessage(task)} />
}

/**
 * A project session that does not exist yet (product/v2/flows/project-and-general-sessions.md part A): the empty page, titled C-SES-7,
 * with the box focused. Nothing is created on the server until the first message is sent, so leaving lists nothing; the first message
 * creates the session, the cache takes the answer at once, and the page becomes the session's own page without a stop in between.
 */
export function NewSessionPage({ projectId, taskId, initial = '' }: { projectId: string | null; taskId?: string; initial?: string }) {
  const location = useLocation()
  const navigate = useNavigate()
  const loaded = useLoaded()
  const general = projectId === null
  const project = useProject(projectId || undefined)
  const connection = useConnection()
  const [opener] = useState(() => describeFocus(document.activeElement))
  const task = useTask(taskId)
  const draftKey = `new:${taskId !== undefined ? `task:${taskId}` : general ? 'general' : projectId}`
  const [draft, setDraft] = useState(() => readDraft(draftKey) || initial)
  const [error, setError] = useState<{ text: string; reason: string; conversation?: string }>()
  const [folderGone, setFolderGone] = useState<string>()
  const sending = useRef(false)
  const archived = project?.closedAt !== undefined

  const ready = loaded && (general || project !== undefined)
  useEffect(() => {
    if (ready) document.getElementById(INPUT_ID)?.focus()
  }, [ready])

  if (loaded && !general && !project)
    return (
      <EmptyState title="That project isn't here any more" icon="chat" headingLevel={2} action="Back to Home" actionIcon="home" onAction={() => navigate('/')}>
        It may have been deleted, or the address is wrong.
      </EmptyState>
    )

  const board = `/projects/${projectId}`
  const sessionsTab = taskId !== undefined ? `/general?task=${encodeURIComponent(taskId)}` : general ? '/conversations' : `${board}/sessions`
  const setText = (text: string) => {
    setDraft(text)
    writeDraft(draftKey, text)
  }
  const close = () => {
    // A page opened from a link or a reload has nothing before it in the app: go to the project's sessions.
    if (location.key === 'default') navigate(sessionsTab, { replace: true })
    else navigate(-1)
    restoreFocus(opener)
  }
  const openFolder = async () => {
    if (general) return toast({ tone: 'warning', text: GENERAL_NO_FOLDER })
    const opened = await openProjectFolder(projectId)
    if (!opened.ok) toast({ tone: 'warning', text: opened.error })
  }

  const send = async (text: string) => {
    if (sending.current || (!general && !project)) return
    sending.current = true
    setError(undefined)
    const made = await createSession({ owner: taskId !== undefined ? { kind: 'task', taskId } : general ? { kind: 'general' } : { kind: 'project', projectId }, prompt: text })
    sending.current = false
    if (made.ok) {
      writeDraft(draftKey, '')
      // The record goes into the cache before the page opens, so it never reads "not here" while the change event is on its way.
      cache.settleSession(made.session)
      navigate(`/sessions/${encodeURIComponent(made.sessionId)}`, { replace: true, state: { focus: 'composer' } })
      return
    }
    if (project && made.status === 400 && made.reason && /folder/i.test(made.reason)) {
      setFolderGone(folderGoneText(project.name))
      setDraft((typed) => typed || text)
      writeDraft(draftKey, readDraft(draftKey) || text)
      return
    }
    if (made.status === 409 && made.sessionId) {
      // Another tab made the conversation first: the words stay for Juan, and the way to it is offered instead of a retry that would be refused again (BUG-119).
      setDraft((typed) => typed || text)
      writeDraft(draftKey, readDraft(draftKey) || text)
      setError({ text, reason: made.error, conversation: made.sessionId })
      return
    }
    setError({ text, reason: made.error })
  }
  const onSend = () => {
    const text = draft.trim()
    if (!text) return
    setText('')
    void send(text)
  }

  const changeFolder = (
    <Button size="sm" variant="secondary" onClick={() => navigate(`${board}/context`)}>
      Change folder
    </Button>
  )
  let gate: { reason: ReactNode; action?: ReactNode } | undefined
  if (archived) gate = { reason: ARCHIVED }
  else if (connection === 'unreachable') gate = { reason: "Can't send right now: Command Center is reconnecting to its background helper." }
  else if (folderGone) gate = { reason: folderGone, action: changeFolder }

  return (
    <div className="cc-session">
      <SessionHeader
        title={general ? 'New conversation' : 'New session'}
        crumbs={taskId !== undefined ? [{ label: 'General tasks', href: '/general' }, ...(task ? [{ label: task.title, href: sessionsTab }] : []), { label: 'New conversation' }] : general ? [{ label: GENERAL_CRUMB, href: '/conversations' }, { label: 'New conversation' }] : project ? [{ label: project.name, href: board, color: project.color }, { label: 'New session' }] : []}
        folder={project?.folder.split(/[\\/]/).filter(Boolean).at(-1)}
        fullFolder={project?.folder}
        menu={headerMenuItems('idle', { onStop: () => undefined, onOpenFolder: () => void openFolder(), onClose: close })}
        readOnly={archived}
        hideView={archived}
        disabledViews={TERMINAL_LATER}
      />
      <div className="cc-session__body">
        <SessionLog>
          {error ? (
            <SessionNote
              kind="error"
              action={
                error.conversation ? (
                  <Button size="sm" variant="ghost" icon="chat" href={`/sessions/${encodeURIComponent(error.conversation)}`}>
                    Open conversation
                  </Button>
                ) : (
                  <Button size="sm" variant="ghost" icon="refresh" onClick={() => void send(error.text)}>
                    Try again
                  </Button>
                )
              }
            >
              {`Couldn't send: ${error.reason.replace(/\.+$/, '')}.`}
            </SessionNote>
          ) : null}
        </SessionLog>
        <div className="cc-session__col">
          <Composer inputId={INPUT_ID} value={draft} onChange={(e) => setText(e.target.value)} onSend={onSend} disabledReason={gate?.reason} disabledAction={gate?.action} mode={general ? 'default' : 'acceptEdits'} lockedMode={general ? READ_ONLY : undefined} />
        </div>
      </div>
    </div>
  )
}
