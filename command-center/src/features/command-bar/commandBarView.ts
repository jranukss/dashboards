/**
 * What the command bar says about a proposal, kept apart from the component so each wording is testable (dialogs.md "Command bar", CR-010).
 */
import type { CommandPage, Proposal } from '../../../shared/commandBar.ts'
import type { Project, ProjectColor, Status, Task } from '../../../shared/model.ts'
import { STATUS_LABEL } from '../../../shared/status.ts'
import type { IconName } from '../../ds/icons'

export const NOT_UNDERSTOOD = "Couldn't tell what to do."
export const GONE = "That isn't here any more."

const PAGE_PATH: Record<CommandPage, string> = { home: '/', general: '/general', due: '/due', weekly: '/notebooks/weekly-sync', settings: '/settings' }
const PAGE_NAME: Record<CommandPage, string> = { home: 'Home', general: 'General tasks', due: 'Due dates', weekly: 'Weekly sync notes', settings: 'Settings' }

/** One line of the "Claude understood" list. `project` shows a colour dot, `mono` the mono type (dates), `strong` the title. */
export interface Row {
  term: string
  kind: 'text' | 'strong' | 'project' | 'mono'
  text: string
  color?: ProjectColor
}

/** A proposal in words: the Command tag, the rows, and the primary button's label (the footer hint is that label in lower case). */
export interface Preview {
  command: string
  icon: IconName
  rows: Row[]
  primary: string
}

/** What a proposal needs from the store to be shown. */
export interface Lookup {
  project(id: string): Project | undefined
  task(id: string): Task | undefined
}

const projectRow = (project: Project | undefined): Row =>
  project ? { term: 'Project', kind: 'project', text: project.name, color: project.color } : { term: 'Project', kind: 'text', text: 'No project (general)' }

/** "Fri, Oct 23" from YYYY-MM-DD. */
export function dueText(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

/** Where `open` goes: a page, or a project's board. */
export const pathFor = (target: string): string => (Object.hasOwn(PAGE_PATH, target) ? PAGE_PATH[target as CommandPage] : `/projects/${encodeURIComponent(target)}`)

/** The task a proposal acts on, once picked: the only candidate, or the one Juan chose. */
export function chosenTask(proposal: Proposal, lookup: Lookup, picked?: string): Task | undefined {
  const known = candidates(proposal, lookup)
  return known.find((t) => t.id === picked) ?? (known.length === 1 ? known[0] : undefined)
}

/** The tasks a start or move proposal names that are still here (a task may be deleted while the bar is open). */
export const candidates = (proposal: Proposal, lookup: Lookup): Task[] => (proposal.taskIds ?? []).flatMap((id) => lookup.task(id) ?? [])

/** The preview of a proposal; undefined when what it points at is gone (a task or project removed in the meantime). */
export function previewOf(proposal: Proposal, lookup: Lookup, task?: Task): Preview | undefined {
  switch (proposal.action) {
    case 'add_task': {
      const project = proposal.projectId ? lookup.project(proposal.projectId) : undefined
      if (proposal.projectId && !project) return undefined
      return {
        command: 'Add task',
        icon: 'plus',
        primary: 'Add task',
        rows: [{ term: 'Title', kind: 'strong', text: proposal.title ?? '' }, projectRow(project), ...(proposal.due ? [{ term: 'Due', kind: 'mono' as const, text: dueText(proposal.due) }] : [])],
      }
    }
    case 'start_in_claude':
    case 'move': {
      if (!task) return undefined
      const taskRows: Row[] = [{ term: 'Task', kind: 'strong', text: task.title }, projectRow(task.projectId ? lookup.project(task.projectId) : undefined)]
      if (proposal.action === 'start_in_claude') return { command: 'Start in Claude', icon: 'play', primary: 'Start in Claude', rows: taskRows }
      const to = STATUS_LABEL[proposal.status as Status]
      return { command: `Move to ${to}`, icon: 'chevron', primary: `Move to ${to}`, rows: taskRows }
    }
    case 'new_session': {
      const project = proposal.projectId ? lookup.project(proposal.projectId) : undefined
      if (!project || project.closedAt !== undefined) return undefined
      return { command: 'New session', icon: 'chat', primary: 'New session', rows: [projectRow(project)] }
    }
    case 'note':
      return { command: 'Send to the Assistant', icon: 'notes', primary: 'Send to the Assistant', rows: [{ term: 'Note', kind: 'text', text: proposal.text ?? '' }] }
    case 'talk_about':
      return { command: 'Start conversation', icon: 'chat', primary: 'Start conversation', rows: [{ term: 'Topic', kind: 'strong', text: proposal.title ?? '' }] }
    case 'open': {
      const target = proposal.target ?? ''
      const name = Object.hasOwn(PAGE_NAME, target) ? PAGE_NAME[target as CommandPage] : lookup.project(target)?.name
      if (!name) return undefined
      return { command: `Go to ${name}`, icon: 'external', primary: `Go to ${name}`, rows: [] }
    }
  }
}

/** The footer's "Enter to ‹action›" ends with the primary label, first letter in lower case ("add task", "move to Done"). */
export const toAction = (label: string): string => `${label.charAt(0).toLowerCase()}${label.slice(1)}`

/** A few sentences the bar would understand, written with the projects and task Juan has (never made-up names). */
export function examples(projects: readonly Project[], tasks: readonly Task[]): string[] {
  const [first, second] = projects
  const task = tasks.find((t) => t.status !== 'done')
  return [
    ...(first ? [`add a task to ${first.name}: hook up calendar, due Friday`] : ['add a task: hook up calendar, due Friday']),
    ...(task ? [`start “${task.title}” in Claude`, `move “${task.title}” to done`] : []),
    ...(second || first ? [`open ${(second ?? first)!.name}`] : []),
    'sync: initech pushed the kickoff to nov',
  ]
}
