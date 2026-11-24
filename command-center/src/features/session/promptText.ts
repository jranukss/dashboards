/**
 * What a request card says, from the request the helper holds (copy C-PERM-1 to C-PERM-4, C-PLAN-1, C-Q-0): the heading, the icon kind and the
 * body the card shows. The text itself is already made safe by the helper; this only chooses where each part goes.
 */
import type { ChatPrompt } from '../../../shared/chat.ts'
import type { PermissionCardProps } from '../../ds/organisms/PermissionCard'
import type { QuestionItem } from '../../ds/organisms/QuestionCard'

type Kind = NonNullable<PermissionCardProps['kind']>

const COMMAND = new Set(['Bash', 'PowerShell'])
const EDIT = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit'])
const READ = new Set(['Read', 'Glob', 'Grep'])
const WEB = new Set(['WebFetch', 'WebSearch'])

/** The questions of a question request, as the card draws them. An unreadable one is dropped (the helper has already refused those). */
export function questionsOf(prompt: ChatPrompt): QuestionItem[] {
  const raw = prompt.input.questions
  if (!Array.isArray(raw)) return []
  return raw.flatMap((entry, index): QuestionItem[] => {
    const q = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {}
    if (typeof q.question !== 'string') return []
    const options = Array.isArray(q.options) ? q.options : []
    return [
      {
        id: String(index),
        question: q.question,
        ...(typeof q.header === 'string' && q.header ? { header: q.header } : {}),
        multi: q.multiSelect === true,
        options: options.flatMap((o): QuestionItem['options'] => {
          const option = o && typeof o === 'object' ? (o as Record<string, unknown>) : {}
          return typeof option.label === 'string' ? [{ label: option.label, ...(typeof option.description === 'string' && option.description ? { description: option.description } : {}) }] : []
        }),
      },
    ]
  })
}

export function questionHeading(count: number): string {
  return count === 1 ? 'Claude has a question' : `Claude has ${count} questions`
}

/** The heading of a card: C-PERM-1 to C-PERM-4, C-PLAN-1 and C-Q-0. */
export function cardHeading(prompt: ChatPrompt): string {
  if (prompt.kind === 'plan') return 'Claude has a plan'
  if (prompt.kind === 'question') return questionHeading(Math.max(1, questionsOf(prompt).length))
  const { toolName } = prompt
  if (COMMAND.has(toolName)) return 'Claude wants to run a command'
  if (EDIT.has(toolName)) return toolName === 'Write' && prompt.line.startsWith('Create ') ? 'Claude wants to create a file' : 'Claude wants to edit a file'
  if (toolName === 'WebFetch') return 'Claude wants to open a web page'
  if (toolName === 'WebSearch') return 'Claude wants to search the web'
  return `Claude wants to use ${toolName}`
}

export function cardKind(prompt: ChatPrompt): Kind {
  if (prompt.kind === 'plan') return 'plan'
  if (COMMAND.has(prompt.toolName)) return 'command'
  if (EDIT.has(prompt.toolName)) return 'edit'
  if (READ.has(prompt.toolName)) return 'read'
  if (WEB.has(prompt.toolName)) return 'web'
  return 'other'
}

export interface CardBody {
  /** A reason in a sentence, when Claude or the permission rules gave one. */
  summary?: string
  code?: string
  path?: string
  diff?: NonNullable<PermissionCardProps['diff']>
  /** A web address or a search, shown as wrapping text. */
  text?: string
}

const lines = (text: string, t: 'add' | 'del') => (text === '' ? [] : text.split('\n').map((line) => ({ t, text: line })))

/** An Edit's summary is "file, --- old, the old text, +++ new, the new text" (T15.09): back into a diff the card can draw. */
function editDiff(summary: string): CardBody['diff'] {
  const parts = /^([^\n]*)\n--- old\n([\s\S]*)\n\+\+\+ new\n([\s\S]*)$/.exec(summary)
  if (!parts) return undefined
  const del = lines(parts[2]!, 'del')
  const add = lines(parts[3]!, 'add')
  return { file: parts[1]!, removed: del.length, added: add.length, lines: [...del, ...add] }
}

/** What goes under the heading: the command, the file and its changes, the address, or the tool's input. */
export function cardBody(prompt: ChatPrompt): CardBody {
  const reason = prompt.description ?? prompt.decisionReason
  const body: CardBody = reason ? { summary: reason } : {}
  const { toolName, summary } = prompt
  if (prompt.kind !== 'permission') return body
  if (toolName === 'Edit' || toolName === 'MultiEdit') {
    const diff = editDiff(summary)
    return diff ? { ...body, diff } : { ...body, code: summary }
  }
  if (toolName === 'Write' || toolName === 'Read' || toolName === 'NotebookEdit') return { ...body, path: summary }
  if (WEB.has(toolName)) return { ...body, text: summary }
  return { ...body, code: summary }
}
