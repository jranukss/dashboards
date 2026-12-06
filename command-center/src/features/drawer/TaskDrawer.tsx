import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { useSearchParams } from 'react-router'
import { TITLE_MAX } from '../../../shared/commands.ts'
import type { TaskFields } from '../../../shared/commands.ts'
import type { Priority, Project, Status, Task } from '../../../shared/model.ts'
import { hasSession, isWorking } from '../../../shared/runs.ts'
import { STATUS_LABEL, lanesFor } from '../../../shared/status.ts'
import { useNow } from '../../app/now.ts'
import { cache, useLoaded, useProject, useProjects, useSessions, useTask } from '../../data/cache.ts'
import { send } from '../../data/commands.ts'
import type { CommandReply } from '../../data/api.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { useSaveGate } from '../../data/useSaveGate.ts'
import { Button } from '../../ds/atoms/Button'
import { ColorDot } from '../../ds/atoms/ColorDot'
import { DateInput } from '../../ds/atoms/DateInput'
import { IconButton } from '../../ds/atoms/IconButton'
import { Select } from '../../ds/atoms/Select'
import { StatusBadge } from '../../ds/atoms/StatusBadge'
import { Tag } from '../../ds/atoms/Tag'
import { TextArea } from '../../ds/atoms/TextArea'
import { TextInput } from '../../ds/atoms/TextInput'
import { Combobox } from '../../ds/molecules/Combobox'
import { Field } from '../../ds/molecules/Field'
import { Segmented } from '../../ds/molecules/Segmented'
import { Drawer } from '../../ds/organisms/Drawer'
import { COMBOBOX_OVER, NO_PROJECT } from '../dialogs/AddTaskDialog.tsx'
import { toast } from '../toasts/useToast.ts'
import { clearDraft, readDraft, writeDraft } from './draft.ts'
import { History } from './History.tsx'
import { conversationTaskIds } from '../session/general.ts'
import { TaskConversation } from './TaskConversation.tsx'
import { appSessionOf, endedRun } from '../claude/respondClaude.ts'
import { ContinueInChat, OpenConversation, OpenInClaude, WaitingBanner } from './TaskRespond.tsx'
import { DesktopStillRunning, LaunchBanner, LiveBanner, NoConversation, RunFailure } from './TaskStart.tsx'
import { SessionConversation, SessionDetails } from './TaskTranscript.tsx'
import { TASK_PARAM, useCloseTask, useOpenedAtConversation, useOpenedAtReply } from './useOpenTask.ts'

export const DELETED_ELSEWHERE = 'This task was deleted in another tab.'
export const LINKED_HINT = (folder: string) => `Linked to a Claude session in ${folder}`
const DUE_SAVE_MS = 500
const PRIORITIES: Array<{ value: Priority; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
]

/** What every field of the drawer needs to know about whether it can be changed. */
interface Lock {
  /** Disabled: the project is archived, or the server is not there to save. */
  disabled: boolean
  /** The reason as a tooltip while the server is down; an archived project says so in the footer instead. */
  title: string | undefined
}

/** Saves still on their way. Delete task waits for them, so it goes out with the rev they leave behind (CR06.05-01). */
const saving = new Set<Promise<unknown>>()

function track<T>(save: Promise<T>): Promise<T> {
  saving.add(save)
  void save.finally(() => saving.delete(save))
  return save
}

/** Saves a change to the task. A conflict and an unreachable server are explained by the toast system; a refusal is shown here. */
async function patch(task: Task, set: Partial<TaskFields>, expect: Partial<TaskFields>, keepalive?: boolean): Promise<CommandReply> {
  const reply = await track(send({ type: 'task.patch', payload: { id: task.id, set }, expect }, { keepalive }))
  if (reply.kind === 'refused') toast({ tone: 'warning', text: reply.error })
  return reply
}

/** The task's drawer when the address says `?task=<id>`; nothing otherwise. Mounted once, by the app layout. */
export function TaskDrawer() {
  const id = useSearchParams()[0].get(TASK_PARAM)
  return id ? <OpenTaskDrawer key={id} id={id} /> : null
}

function OpenTaskDrawer({ id }: { id: string }) {
  const close = useCloseTask()
  const loaded = useLoaded()
  const task = useTask(id)
  const project = useProject(task?.projectId)
  const conversation = conversationTaskIds(useSessions()).has(id)
  const canSave = useCanSave()
  const gate = useSaveGate()
  const atConversation = useOpenedAtConversation()
  const atReply = useOpenedAtReply()
  const base = useId()
  const now = useNow()
  const penId = `${base}-pen`
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState('')
  const finished = useRef(false)
  const seen = useRef(false)
  /** Set while this drawer deletes its own task, so the task going away is not reported as another tab's doing. */
  const deleting = useRef(false)

  // A task that was there and is gone was deleted elsewhere. One that never was (a stale link) just closes.
  useEffect(() => {
    if (task) {
      seen.current = true
      return
    }
    if (!loaded) return
    if (seen.current && !deleting.current) toast({ tone: 'info', text: DELETED_ELSEWHERE })
    close()
  }, [task, loaded, close])

  const readOnly = project?.closedAt !== undefined
  const lock: Lock = { disabled: readOnly || !canSave, title: readOnly || canSave ? undefined : CANNOT_SAVE_REASON }

  const remove = async () => {
    if (!task || lock.disabled) return
    deleting.current = true
    // A field that saves on blur has just started its save when this button is pressed; the delete needs the rev that save leaves.
    await Promise.all([...saving])
    const current = cache.task(task.id)
    if (!current) {
      deleting.current = false
      return
    }
    const reply = await send({ type: 'task.delete', payload: { id: current.id }, expect: { rev: current.rev } })
    if (reply.kind === 'refused') toast({ tone: 'warning', text: reply.error })
    if (reply.kind !== 'ok' || !reply.result.pendingDeleteId) {
      deleting.current = false
      return
    }
    // The delete is final once the toast closes or another one replaces it; Undo puts the task back where it was.
    const pending = reply.result.pendingDeleteId
    toast({
      tone: 'success',
      text: `Deleted “${current.title}”`,
      action: { label: 'Undo', run: () => send({ type: 'task.undoDelete', payload: { id: pending } }) },
      onDismiss: () => void send({ type: 'pendingDelete.finalize', payload: { id: pending } }),
    })
  }

  if (loaded && !task) return null

  const startEditing = () => {
    if (!task) return
    finished.current = false
    setTitle(task.title)
    setEditing(true)
  }

  // Enter and blur save, Escape reverts, an empty title reverts too (DQ-005). Only Enter and Escape put focus back on the pen.
  const finish = (save: boolean, refocus: boolean) => {
    if (finished.current || !task) return
    finished.current = true
    setEditing(false)
    const text = title.trim()
    if (save && text && text !== task.title && canSave) void patch(task, { title: text }, { title: task.title })
    if (refocus) requestAnimationFrame(() => document.getElementById(penId)?.focus())
  }

  const onTitleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      finish(true, true)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      finish(false, true)
    }
  }

  const titleAction = !task || readOnly ? undefined : editing ? (
    <TextInput
      className="min-w-0 flex-1"
      aria-label="Title"
      value={title}
      maxLength={TITLE_MAX}
      autoComplete="off"
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setTitle(e.target.value)}
      onKeyDown={onTitleKeyDown}
      onBlur={() => finish(true, false)}
    />
  ) : (
    <IconButton id={penId} icon="pen" label="Edit title" variant="ghost" disabled={readOnly} {...(readOnly ? {} : gate)} onClick={startEditing} />
  )

  return (
    <Drawer
      open
      loading={!task}
      className={editing ? 'cc-drawer--editing-title' : undefined}
      title={task?.title ?? 'Loading task'}
      titleAction={titleAction}
      eyebrow={task && <Eyebrow task={task} project={project} conversation={conversation} />}
      footer={
        readOnly ? (
          <span className="caption text-muted">Read-only while the project is archived</span>
        ) : task ? (
          <>
            {/* The live banner has this button itself while Claude is working. */}
            {hasSession(task) && !task.session!.launch && !isWorking(task, false) && (appSessionOf(task) ? <OpenConversation sessionId={appSessionOf(task)!} /> : endedRun(task) ? <ContinueInChat task={task} /> : <OpenInClaude task={task} />)}
            <span className="flex-1" />
            <Button variant="danger" icon="trash" {...gate} onClick={() => void remove()}>
              Delete task
            </Button>
          </>
        ) : undefined
      }
      onClose={close}
    >
      {task && (
        <>
          <LaunchBanner task={task} />
          <LiveBanner task={task} readOnly={readOnly} />
          <WaitingBanner task={task} readOnly={readOnly} focusReply={atReply} />
          <DesktopStillRunning task={task} readOnly={readOnly} />
          <RunFailure task={task} />
          <Details task={task} lock={lock} />
          <Fields task={task} lock={lock} />
          {!readOnly && task.projectId !== undefined && !hasSession(task) && !task.chat && !conversation && task.status !== 'done' && <NoConversation task={task} project={project} />}
          {(task.projectId === undefined || task.chat || conversation) && <TaskConversation task={task} readOnly={readOnly} atConversation={atConversation} />}
          {hasSession(task) && task.session!.cliSessionId && !task.session!.launch && <SessionConversation task={task} atConversation={atConversation} />}
          {hasSession(task) && !task.session!.launch && <SessionDetails task={task} now={now} />}
          <History entries={task.history} />
        </>
      )}
    </Drawer>
  )
}

function Eyebrow({ task, project, conversation }: { task: Task; project: Project | undefined; conversation: boolean }) {
  return (
    <>
      <StatusBadge status={task.status} />
      {/* A launch still waiting for Claude desktop is not a conversation yet. */}
      {((hasSession(task) && !task.session!.launch) || task.chat || conversation) && <Tag tone="claude">Claude</Tag>}
      {project ? (
        <a className="cc-link inline-flex items-center gap-1_5" href={`/projects/${project.id}`}>
          <ColorDot color={project.color} faded={project.closedAt !== undefined} />
          {project.name}
        </a>
      ) : (
        <a className="cc-link" href="/general">General task</a>
      )}
    </>
  )
}

/** Details save when the field loses focus; Escape reverts a change that is not saved yet. What is typed is kept per task until then. */
function Details({ task, lock }: { task: Task; lock: Lock }) {
  const id = useId()
  const [draft, setDraft] = useState<string | undefined>(() => {
    const kept = readDraft(task.id)
    return kept !== undefined && kept !== task.details ? kept : undefined
  })

  const change = (text: string) => {
    setDraft(text)
    if (text === task.details) clearDraft(task.id)
    else writeDraft(task.id, text)
  }

  const revert = () => {
    setDraft(undefined)
    clearDraft(task.id)
  }

  const save = async () => {
    if (draft === undefined || lock.disabled) return
    if (draft === task.details) return revert()
    // A refusal, a conflict or a dead server leave what was typed in the field (architecture §4.1).
    const reply = await patch(task, { details: draft }, { details: task.details })
    if (reply.kind === 'ok') revert()
  }

  return (
    <Field label="Details" htmlFor={id}>
      <TextArea
        id={id}
        rows={4}
        value={draft ?? task.details}
        disabled={lock.disabled}
        title={lock.title}
        placeholder="Anything that helps whoever picks this up"
        onChange={(e) => change(e.target.value)}
        onBlur={() => void save()}
        onKeyDown={(e) => {
          if (e.key !== 'Escape' || draft === undefined) return
          e.preventDefault()
          revert()
        }}
      />
    </Field>
  )
}

function Fields({ task, lock }: { task: Task; lock: Lock }) {
  const base = useId()
  const { active, archived } = useProjects()
  const conversation = conversationTaskIds(useSessions()).has(task.id)
  const own = task.projectId === undefined ? undefined : [...active, ...archived].find((p) => p.id === task.projectId)
  const statuses: Status[] = lanesFor(task).includes(task.status) ? [...lanesFor(task)] : [task.status, ...lanesFor(task)]
  const options = [{ value: '', label: NO_PROJECT }, ...(own && own.closedAt !== undefined ? [{ value: own.id, label: own.name, color: own.color }] : []), ...active.map((p) => ({ value: p.id, label: p.name, color: p.color }))]
  const linked = task.projectId !== undefined && hasSession(task)
  const projectLocked = lock.disabled || linked

  const moveTo = (status: Status) => {
    if (status === task.status) return
    void track(send({ type: 'task.move', payload: { id: task.id, status }, expect: { status: task.status } })).then((reply) => {
      if (reply.kind === 'refused') toast({ tone: 'warning', text: reply.error })
    })
  }

  const chooseProject = async (value: string) => {
    if (value === (task.projectId ?? '')) return
    const reply = await patch(task, { projectId: value || null }, { projectId: task.projectId ?? null })
    if (reply.kind !== 'ok') return
    const target = options.find((o) => o.value === value)
    const kept = task.session !== undefined || task.chat !== undefined || conversation
    toast({ tone: 'success', text: target && value ? `Moved to ${target.label}.${kept ? ' The conversation stays with the task.' : ''}` : 'Moved to General tasks' })
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Field label="Move to" htmlFor={`${base}-status`}>
        <Select id={`${base}-status`} options={statuses.map((s) => ({ value: s, label: STATUS_LABEL[s] }))} value={task.status} disabled={lock.disabled} title={lock.title} onChange={(e) => moveTo(e.target.value as Status)} />
      </Field>
      <Field label="Project" htmlFor={`${base}-project`} hint={linked ? LINKED_HINT(task.session!.folder) : undefined}>
        {options.length > COMBOBOX_OVER ? (
          <span title={lock.title} className="contents">
            <Combobox id={`${base}-project`} options={options} value={task.projectId ?? ''} disabled={projectLocked} onChange={(v) => void chooseProject(v)} />
          </span>
        ) : (
          <Select id={`${base}-project`} options={options} value={task.projectId ?? ''} disabled={projectLocked} title={lock.title} onChange={(e) => void chooseProject(e.target.value)} />
        )}
      </Field>
      <Field label="Due" htmlFor={`${base}-due`}>
        <DueField id={`${base}-due`} task={task} lock={lock} />
      </Field>
      <div className="cc-field md:col-span-2">
        <div className="cc-field__label small">
          <span className="font-semibold">Priority</span>
        </div>
        <span title={lock.title} className="contents">
          <Segmented label="Priority" options={PRIORITIES} value={task.priority} disabled={lock.disabled} onChange={(v) => void patch(task, { priority: v as Priority }, { priority: task.priority })} />
        </span>
      </div>
    </div>
  )
}

/**
 * The date is saved a moment after the last change and when the field loses focus, so typing a year does not save every digit.
 * A change still waiting when the drawer closes (Back fires no blur) or the page unloads is saved then; Escape drops it.
 */
function DueField({ id, task, lock }: { id: string; task: Task; lock: Lock }) {
  const [draft, setDraft] = useState<string>()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  /** The value not yet sent. Set in the handler, not in render, so a close in the same tick still sees it. */
  const pending = useRef<string>(undefined)
  const latest = useRef({ task, draft, locked: lock.disabled })
  useEffect(() => {
    latest.current = { task, draft, locked: lock.disabled }
  })

  const flush = (keepalive: boolean) => {
    clearTimeout(timer.current)
    const value = pending.current
    pending.current = undefined
    const { task: current, locked } = latest.current
    if (value === undefined || (locked && !keepalive) || value === (current.due ?? '')) return
    void patch(current, { due: value || null }, { due: current.due ?? null }, keepalive)
  }

  const commit = (value: string) => {
    pending.current = value
    setDraft(undefined)
    flush(false)
  }

  useEffect(() => {
    // The page closing also drops the event stream, which reads as unreachable; the edit was made while saving was on, so it is sent anyway.
    const unload = () => flush(true)
    window.addEventListener('pagehide', unload)
    return () => {
      window.removeEventListener('pagehide', unload)
      flush(false)
    }
  }, [])

  return (
    <DateInput
      id={id}
      value={draft ?? task.due ?? ''}
      disabled={lock.disabled}
      title={lock.title}
      onChange={(e) => {
        const value = e.target.value
        setDraft(value)
        pending.current = value
        clearTimeout(timer.current)
        timer.current = setTimeout(() => commit(value), DUE_SAVE_MS)
      }}
      onBlur={() => latest.current.draft !== undefined && commit(latest.current.draft)}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || draft === undefined) return
        e.preventDefault()
        clearTimeout(timer.current)
        pending.current = undefined
        setDraft(undefined)
      }}
      onClear={() => commit('')}
    />
  )
}
