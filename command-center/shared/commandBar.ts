/** What the command bar's parser answers (R-CMD-1, Q-020): the server builds it (server/command/), the bar in the browser shows it. */
import type { Status } from './model.ts'

export const ACTIONS = ['add_task', 'start_in_claude', 'note', 'talk_about', 'open', 'move', 'new_session'] as const
export type CommandAction = (typeof ACTIONS)[number]

export const PAGES = ['home', 'general', 'due', 'weekly', 'settings'] as const
export type CommandPage = (typeof PAGES)[number]

/** The longest sentence the parser takes. */
export const MAX_TEXT_CHARS = 2000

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
