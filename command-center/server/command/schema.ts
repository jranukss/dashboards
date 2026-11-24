/**
 * What the command bar asks Claude for (R-CMD-1, Q-020): one of seven actions with its fields, or
 * `understood: false` with a hint. The schema has no owner field on purpose: "for Claude" is ignored.
 */
import { ACTIONS, PAGES } from '../../shared/commandBar.ts'
import type { Status } from '../../shared/model.ts'

// The actions, pages and the answer's shape are shared with the command bar in the browser.
export { ACTIONS, PAGES }
export type { CommandAction, CommandPage, ParseResult, Proposal } from '../../shared/commandBar.ts'

/** The most candidate tasks a proposal lists (Q-019). */
export const MAX_CANDIDATES = 5
export const MAX_TITLE_CHARS = 200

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
    projectId: { type: 'string', description: 'An id from the projects list; new_session: the project the session is for' },
    due: { type: 'string', description: 'YYYY-MM-DD' },
    taskIds: { type: 'array', maxItems: MAX_CANDIDATES, items: { type: 'string' }, description: 'start_in_claude and move: ids from the tasks list, best match first' },
    target: { type: 'string', description: `open: one of ${PAGES.join(', ')}, or a project id` },
    status: { type: 'string', enum: [...STATUSES], description: 'move: the new status' },
    text: { type: 'string', description: 'note: the text for the Weekly sync notes' },
  },
} as const
