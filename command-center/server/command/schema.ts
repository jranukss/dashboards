/**
 * What the command bar asks Claude for (R-CMD-1, Q-020): one of six actions with its fields, or
 * `understood: false` with a hint. The schema has no owner field on purpose: "for Claude" is ignored.
 */
import type { Status } from '../../shared/model.ts'

export const ACTIONS = ['add_task', 'start_in_claude', 'note', 'talk_about', 'open', 'move'] as const
export type CommandAction = (typeof ACTIONS)[number]

/** The most candidate tasks a proposal lists (Q-019). */
export const MAX_CANDIDATES = 5
export const MAX_TITLE_CHARS = 200

export const PAGES = ['home', 'general', 'due', 'weekly', 'settings'] as const
export type CommandPage = (typeof PAGES)[number]

export const STATUSES: readonly Status[] = ['pending', 'progress', 'waiting', 'review', 'done']

export const COMMAND_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    understood: { type: 'boolean', description: 'false when the sentence is not one of the actions' },
    hint: { type: 'string', description: 'With understood false: one short sentence on what was missing' },
    action: { type: 'string', enum: [...ACTIONS] },
    title: { type: 'string', description: 'add_task: the task title; talk_about: the topic' },
    details: { type: 'string' },
    projectId: { type: 'string', description: 'An id from the projects list' },
    due: { type: 'string', description: 'YYYY-MM-DD' },
    taskIds: { type: 'array', maxItems: MAX_CANDIDATES, items: { type: 'string' }, description: 'start_in_claude and move: ids from the tasks list, best match first' },
    target: { type: 'string', description: `open: one of ${PAGES.join(', ')}, or a project id` },
    status: { type: 'string', enum: [...STATUSES], description: 'move: the new status' },
    text: { type: 'string', description: 'note: the text for the Weekly sync notes' },
  },
} as const

/** The proposal the route answers with: only fields the action uses, ids checked against the store. */
export interface Proposal {
  action: CommandAction
  title?: string
  details?: string
  projectId?: string
  due?: string
  taskIds?: string[]
  target?: string
  status?: Status
  text?: string
}

export type ParseResult =
  | { result: 'proposal'; proposal: Proposal }
  | { result: 'not-understood'; hint?: string }
  | { result: 'archived'; projectId: string; projectName: string }
  | { result: 'unreachable'; message: string; reason?: string }
