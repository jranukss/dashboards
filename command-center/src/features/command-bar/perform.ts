/**
 * Doing what the command bar proposed (R-CMD-1): Claude only proposes, the app performs, each action through the same
 * calls and toasts as the same action elsewhere. A refusal comes back as text for the bar to show; the bar stays open.
 */
import type { NavigateFunction } from 'react-router'
import type { Proposal } from '../../../shared/commandBar.ts'
import type { Task } from '../../../shared/model.ts'
import { STATUS_LABEL } from '../../../shared/status.ts'
import { sendToAssistant } from '../../data/api.ts'
import type { CommandReply } from '../../data/api.ts'
import { cache } from '../../data/cache.ts'
import { send } from '../../data/commands.ts'
import { createSession } from '../../data/sessions.ts'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { unarchiveProject } from '../archive/projectArchive.ts'
import { appSessionOf } from '../claude/respondClaude.ts'
import { startClaude } from '../claude/startClaude.ts'
import { checkNewSession, newSessionPath } from '../projectSessions/newSession.ts'
import { toast } from '../toasts/useToast.ts'
import { watchForQuestion } from './assistantQuestion.ts'
import { GONE, pathFor } from './commandBarView.ts'

export const NEWER_DATA_RETRY = 'Loaded newer data saved in another tab. Try again.'

/** What the action needs from the page it runs on. */
export interface Env {
  navigate: NavigateFunction
  pathname: string
  openTask(id: string, options: { atConversation: boolean }): void
}

/** `ok`: done, the bar closes. Otherwise the bar stays and shows `error` at the top. */
export type Outcome = { ok: true } | { ok: false; error: string }

const done: Outcome = { ok: true }

/** A command's reply as an outcome: a refusal's own text, a server that is not there, or newer data. */
export function outcomeOf(reply: CommandReply): Outcome {
  if (reply.kind === 'ok') return done
  if (reply.kind === 'refused') return { ok: false, error: reply.error }
  if (reply.kind === 'unreachable') return { ok: false, error: CANNOT_SAVE_REASON }
  return { ok: false, error: NEWER_DATA_RETRY }
}

const WEEKLY = '/notebooks/weekly-sync'

async function addTask(proposal: Proposal, env: Env): Promise<Outcome> {
  const project = proposal.projectId ? cache.project(proposal.projectId) : undefined
  const reply = await send({
    type: 'task.create',
    payload: {
      id: crypto.randomUUID(),
      title: proposal.title ?? '',
      ...(proposal.details && { details: proposal.details }),
      ...(proposal.due && { due: proposal.due }),
      priority: 'none',
      ...(project && { projectId: project.id }),
    },
  })
  if (reply.kind !== 'ok') return outcomeOf(reply)
  const board = project ? `/projects/${project.id}` : '/general'
  toast({
    tone: 'success',
    text: project ? `Task added to ${project.name} · Pending` : 'General task added',
    ...(env.pathname !== board && { action: { label: 'View', run: () => env.navigate(board) } }),
  })
  return done
}

async function note(proposal: Proposal, env: Env): Promise<Outcome> {
  const open = () => env.navigate(WEEKLY)
  const watch = watchForQuestion(open)
  const result = await sendToAssistant(proposal.text ?? '')
  if (!result.ok) {
    watch.stop()
    return { ok: false, error: result.error }
  }
  toast({ tone: 'success', text: 'Sent to Weekly sync notes', action: { label: 'Open', run: open } })
  return done
}

async function talkAbout(proposal: Proposal, env: Env): Promise<Outcome> {
  const id = crypto.randomUUID()
  const title = proposal.title ?? ''
  const created = await send({ type: 'task.create', payload: { id, title, priority: 'none' } })
  if (created.kind !== 'ok') return outcomeOf(created)
  // A general task's conversation is its chat session; it is read-only, in the conversations folder, and never moves the task (T18.02).
  const sent = await createSession({ owner: { kind: 'task', taskId: id }, prompt: title })
  if (!sent.ok) {
    // The task exists: its drawer offers Try again, so say where it went and why the message did not.
    toast({ tone: 'warning', text: sent.error, action: { label: 'Open', run: () => env.openTask(id, { atConversation: true }) } })
    return done
  }
  toast({ tone: 'success', text: `Started a conversation about “${title}”`, action: { label: 'Open', run: () => env.openTask(id, { atConversation: true }) } })
  return done
}

async function newSession(proposal: Proposal, env: Env): Promise<Outcome> {
  const project = proposal.projectId ? cache.project(proposal.projectId) : undefined
  if (!project || project.closedAt !== undefined) return { ok: false, error: GONE }
  const checked = await checkNewSession(project)
  if (!checked.ok) return checked
  env.navigate(newSessionPath(project.id))
  return done
}

async function move(proposal: Proposal, task: Task | undefined): Promise<Outcome> {
  const current = task && cache.task(task.id)
  if (!current || !proposal.status) return { ok: false, error: GONE }
  const reply = await send({ type: 'task.move', payload: { id: current.id, status: proposal.status }, expect: { status: current.status } })
  if (reply.kind !== 'ok') return outcomeOf(reply)
  toast({ tone: 'info', text: `Moved “${current.title}” to ${STATUS_LABEL[proposal.status]}` })
  return done
}

/** A task that already has its session opens it; a start says how it went on a toast, as everywhere Start in Claude is pressed. */
async function startTask(task: Task, env: Env) {
  const app = appSessionOf(cache.task(task.id) ?? task)
  if (app) env.navigate(`/sessions/${encodeURIComponent(app)}`)
  else await startClaude(task.id, { navigate: env.navigate })
}

/** Runs the proposal. `task` is the one Juan picked when the proposal named several. */
export async function perform(proposal: Proposal, task: Task | undefined, env: Env): Promise<Outcome> {
  switch (proposal.action) {
    case 'add_task':
      return addTask(proposal, env)
    case 'start_in_claude':
      if (!task) return { ok: false, error: GONE }
      await startTask(task, env)
      return done
    case 'note':
      return note(proposal, env)
    case 'talk_about':
      return talkAbout(proposal, env)
    case 'open':
      env.navigate(pathFor(proposal.target ?? ''))
      return done
    case 'move':
      return move(proposal, task)
    case 'new_session':
      return newSession(proposal, env)
  }
}

/** Unarchive from the archived marker: exactly the project whose id the parser found, never a lookup by name. */
export async function unarchive(projectId: string, navigate: NavigateFunction): Promise<Outcome> {
  const project = cache.project(projectId)
  if (!project) return { ok: false, error: GONE }
  return outcomeOf(await unarchiveProject(project, navigate))
}
