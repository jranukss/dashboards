/**
 * Permission and question prompts (ADR-014, architecture §5.1). The SDK calls `canUseTool` when Claude wants a tool or
 * asks Juan something; the request is held here, described safely, and the SDK's promise resolves only when Juan
 * answers (allow once, allow always, deny with a message, the answers to a question, or a plan decision) or when the
 * SDK aborts the request (then the prompt is forgotten and the SDK gets `null`: nothing is written back).
 *
 * Prompts live in memory only. Nothing is ever answered on Juan's behalf, in any permission mode: `AskUserQuestion` and
 * `ExitPlanMode` always wait for him. Written from the SDK's `CanUseTool` contract and its "Handle approvals and user
 * input" guide, in the shape of Orca's inbound-control and prompt-registry modules (MIT); no code is copied.
 *
 * Text that came from Claude (command, path, questions, plan) is stripped of ANSI escapes and control characters
 * before it is shown. Newlines and tabs stay (a command or a diff has lines); carriage returns become newlines.
 */
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import path from 'node:path'
import type { CanUseTool, PermissionResult, PermissionUpdate } from '@anthropic-ai/claude-agent-sdk'
import type { AnsweredQuestion, ChatItem } from '../../../shared/chat.ts'
import type { ClaudeSession } from '../../../shared/model.ts'
import { ruleWords } from '../../../shared/promptRule.ts'
import { describeTool } from '../transcript.ts'

export type PermissionModeName = ClaudeSession['permissionMode']

export type PromptKind = 'permission' | 'question' | 'plan'

/** A request waiting for Juan. `input` and `suggestions` are sanitised copies; the originals stay here to build the answer. */
export interface PendingPrompt {
  promptId: string
  kind: PromptKind
  toolName: string
  summary: string
  input: Record<string, unknown>
  suggestions: PermissionUpdate[]
  /** Offered only when Claude asked for it to be possible and there is a rule to remember. */
  allowAlways: boolean
  title?: string
  description?: string
  decisionReason?: string
  blockedPath?: string
  /** The question line (C-ASK-1 to C-ASK-6) the board, notifications and receipts show. */
  line: string
  at: number
}

/** What a request leaves in the log when it is answered or taken back: the receipt the helper keeps (architecture §5.6). */
export type Receipt = Extract<ChatItem, { kind: 'answered' | 'withdrawn' }>

export type PromptReply =
  | { allow: 'once' | 'always' }
  | { deny: string }
  | { answers: Record<string, string | string[]>; response?: string }
  | { plan: 'acceptEdits' | 'default' }

export type AnswerResult = { ok: true } | { ok: false; status: 400 | 404; error: string }

/** Longest old or new string of an Edit shown in a summary. */
export const EDIT_TEXT_CAP = 2000
/** Longest request line (C-ASK-1 to C-ASK-7) kept on the session record. */
const LINE_CAP = 80

export const UNREADABLE = 'Command Center could not read this request.'
const DENIED = 'The user denied this request.'

// oxlint-disable-next-line no-control-regex
const ANSI = /(?:\u001b(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001b]*(?:\u0007|\u001b\\)?|[P^_X][^\u001b]*(?:\u001b\\)?|[@-Z\\-_])|\u009b[0-?]*[ -/]*[@-~])/g
// C0 except tab and newline, DEL, C1, soft hyphen, zero-width characters, the bidirectional controls that can reorder
// text, line and paragraph separators, invisible operators and deprecated format characters, the invisible fillers
// (combining grapheme joiner, Hangul fillers, Mongolian vowel separator), the interlinear annotation and object
// replacement characters, the BOM, the Unicode tag block and variation selectors 17 to 256 (hidden text). U+FE00 to
// U+FE0F stay: they select emoji presentation. The 8-bit C1 CSI (U+009B) goes with its parameters in `ANSI`.
// oxlint-disable-next-line no-control-regex, no-misleading-character-class
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\u3164\ufeff\uffa0\ufff9-\ufffc\u{e0000}-\u{e007f}\u{e0100}-\u{e01ef}]/gu

/** `text` without ANSI escapes and control characters. */
export function sanitise(text: string): string {
  return text.replace(ANSI, '').replace(/\r\n?/g, '\n').replace(CONTROL, '')
}

function sanitiseDeep(value: unknown): unknown {
  if (typeof value === 'string') return sanitise(value)
  if (Array.isArray(value)) return value.map(sanitiseDeep)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [sanitise(k), sanitiseDeep(v)]))
  return value
}

const cap = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)
const firstLine = (text: string) => sanitise(text).split('\n').find((l) => l.trim()) ?? ''
const str = (value: unknown) => (typeof value === 'string' ? value : undefined)

interface Question {
  question: string
  header?: string
  multiSelect: boolean
}

/** The questions of an `AskUserQuestion` input, or undefined when it cannot be read. */
function questionsOf(input: Record<string, unknown>): Question[] | undefined {
  const raw = input.questions
  if (!Array.isArray(raw) || !raw.length) return undefined
  const questions: Question[] = []
  for (const q of raw) {
    const text = q && typeof q === 'object' ? str((q as Record<string, unknown>).question) : undefined
    if (!text) return undefined
    questions.push({ question: text, header: str((q as Record<string, unknown>).header), multiSelect: (q as Record<string, unknown>).multiSelect === true })
  }
  return questions
}

/** The path as the folder shows it: relative to the session's folder when inside it, slashes forward. */
function shownPath(file: string, cwd: string): string {
  const relative = path.relative(cwd, file)
  const inside = relative && !relative.startsWith('..') && !path.isAbsolute(relative)
  return sanitise(inside ? relative : file).replace(/\\/g, '/')
}

/** What the prompt shows under its heading. */
function summaryOf(kind: PromptKind, tool: string, input: Record<string, unknown>): string {
  if (kind === 'plan') return sanitise(str(input.plan) ?? '')
  if (kind === 'question') return (questionsOf(input) ?? []).map((q) => sanitise(q.question)).join('\n')
  const file = str(input.file_path)
  switch (tool) {
    case 'Bash':
    case 'PowerShell':
      return sanitise(str(input.command) ?? '')
    case 'Write':
      return sanitise(file ?? '')
    case 'Edit': {
      const old = cap(sanitise(str(input.old_string) ?? ''), EDIT_TEXT_CAP)
      const next = cap(sanitise(str(input.new_string) ?? ''), EDIT_TEXT_CAP)
      return `${sanitise(file ?? '')}\n--- old\n${old}\n+++ new\n${next}`
    }
    case 'WebFetch':
      return sanitise(str(input.url) ?? '')
    case 'WebSearch':
      return sanitise(str(input.query) ?? '')
    case 'Read':
      return sanitise(file ?? '')
    case 'NotebookEdit':
      return sanitise(str(input.notebook_path) ?? '')
    case 'Glob':
    case 'Grep': {
      const where = str(input.path)
      return `${sanitise(str(input.pattern) ?? '')}${where ? `\nin ${sanitise(where)}` : ''}`
    }
    default:
      return `${cap(sanitise(describeTool(tool, input)), LINE_CAP)}\n${cap(JSON.stringify(sanitiseDeep(input), null, 2), EDIT_TEXT_CAP)}`
  }
}

/** The question line the board, Home and notifications show (copy C-ASK-1 to C-ASK-6). */
function lineOf(kind: PromptKind, tool: string, input: Record<string, unknown>, cwd: string, label: string): string {
  if (kind === 'plan') return "Approve Claude's plan?"
  if (kind === 'question') {
    const all = questionsOf(input) ?? []
    return `${cap(firstLine(all[0]?.question ?? ''), LINE_CAP)}${all.length > 1 ? ` (+${all.length - 1} more)` : ''}`
  }
  const file = str(input.file_path)
  switch (tool) {
    case 'Bash':
    case 'PowerShell':
      return `Run \`${cap(firstLine(str(input.command) ?? ''), LINE_CAP)}\`?`
    case 'Edit':
      return `Edit ${file ? shownPath(file, cwd) : 'a file'}?`
    case 'Write':
      return `${file && !existsSync(path.resolve(cwd, file)) ? 'Create' : 'Edit'} ${file ? shownPath(file, cwd) : 'a file'}?`
    case 'WebFetch': {
      const host = (() => {
        try {
          return new URL(str(input.url) ?? '').hostname
        } catch {
          return ''
        }
      })()
      return host ? `Open ${sanitise(host)}?` : 'Open a web page?'
    }
    case 'WebSearch':
      return `Search the web for “${cap(firstLine(str(input.query) ?? ''), LINE_CAP)}”?`
    default:
      return `Use ${cap(label, LINE_CAP)}?`
  }
}

interface Entry {
  prompt: PendingPrompt
  /** The input as Claude sent it: the answer echoes it back. */
  input: Record<string, unknown>
  /** The suggestions as the SDK sent them: "always" echoes them back byte for byte. */
  suggestions: PermissionUpdate[]
  questions: Question[]
  settle: (result: PermissionResult | null) => void
}

export interface PromptRegistryDeps {
  /** The prompts now pending for `sessionId`, oldest first, after every change (a new one, an answer, a cancel). */
  onChange: (sessionId: string, pending: PendingPrompt[], line: string | undefined) => void
  /** A request was answered or taken back by the SDK (not one cancelled with its process): its receipt, before `onChange` tells the new list. */
  onSettled?: (sessionId: string, receipt: Receipt) => void
  /** Puts the running session in `mode` (after a plan is accepted). */
  setMode: (sessionId: string, mode: PermissionModeName) => Promise<void>
  now?: () => number
}

export interface PromptRegistry {
  /** The `canUseTool` for one session, to give the SDK. `cwd` is the folder its paths are shown relative to. */
  canUseTool(sessionId: string, cwd: string): CanUseTool
  /** Passes Juan's reply to the SDK. Refused (nothing changes) when the prompt is gone or the reply does not fit it. */
  answer(sessionId: string, promptId: string, reply: PromptReply): Promise<AnswerResult>
  pending(sessionId: string): PendingPrompt[]
  /** Drops every prompt of the session, answering the SDK `null` (the process is gone or going). Returns the prompts it dropped, oldest first. */
  cancelAll(sessionId: string): PendingPrompt[]
}

const refusal = (error: string, status: 400 | 404 = 400): AnswerResult => ({ ok: false, status, error })

export function createPromptRegistry(deps: PromptRegistryDeps): PromptRegistry {
  const now = deps.now ?? Date.now
  const sessions = new Map<string, Map<string, Entry>>()
  /** Bumped when a session's prompts are cancelled, so a canUseTool from the closed process cannot register more. */
  const generation = new Map<string, number>()

  const list = (sessionId: string) => [...(sessions.get(sessionId)?.values() ?? [])]

  /** The line of the oldest prompt, with how many others wait (C-ASK-7). */
  function lineFor(entries: Entry[]): string | undefined {
    if (!entries.length) return undefined
    return entries.length > 1 ? `${entries[0].prompt.line} (+${entries.length - 1} more)` : entries[0].prompt.line
  }

  function changed(sessionId: string) {
    const entries = list(sessionId)
    deps.onChange(sessionId, entries.map((e) => e.prompt), lineFor(entries))
  }

  function forget(sessionId: string, promptId: string) {
    const held = sessions.get(sessionId)
    if (!held?.delete(promptId)) return false
    if (!held.size) sessions.delete(sessionId)
    return true
  }

  function canUseTool(sessionId: string, cwd: string): CanUseTool {
    const born = generation.get(sessionId) ?? 0
    return (toolName, input, options) =>
      new Promise<PermissionResult | null>((resolve) => {
        // Aborted, or asked after the session's process was closed: nothing would ever cancel it.
        if (options.signal.aborted || (generation.get(sessionId) ?? 0) !== born) return resolve(null)
        const kind: PromptKind = toolName === 'AskUserQuestion' ? 'question' : toolName === 'ExitPlanMode' ? 'plan' : 'permission'
        const readable = typeof toolName === 'string' && !!input && typeof input === 'object'
        const questions = readable && kind === 'question' ? questionsOf(input) : undefined
        if (!readable || (kind === 'question' && !questions) || (kind === 'plan' && typeof input.plan !== 'string')) {
          return resolve({ behavior: 'deny', message: UNREADABLE })
        }
        const suggestions = options.suggestions ?? []
        const label = sanitise(options.displayName ?? toolName)
        const promptId = randomUUID()
        const text = (value: string | undefined) => (value === undefined ? undefined : sanitise(value))
        const prompt: PendingPrompt = {
          promptId,
          kind,
          toolName: sanitise(toolName),
          summary: summaryOf(kind, toolName, input),
          input: sanitiseDeep(input) as Record<string, unknown>,
          suggestions: sanitiseDeep(suggestions) as PermissionUpdate[],
          allowAlways: kind === 'permission' && options.suppressAlwaysAllowRule !== true && suggestions.length > 0,
          ...(options.title !== undefined ? { title: text(options.title) } : {}),
          ...(options.description !== undefined ? { description: text(options.description) } : {}),
          ...(options.decisionReason !== undefined ? { decisionReason: text(options.decisionReason) } : {}),
          ...(options.blockedPath !== undefined ? { blockedPath: text(options.blockedPath) } : {}),
          line: lineOf(kind, toolName, input, cwd, label),
          at: now(),
        }
        const entry: Entry = {
          prompt,
          input,
          suggestions,
          questions: questions ?? [],
          settle: (result) => {
            options.signal.removeEventListener('abort', onAbort)
            resolve(result)
          },
        }
        const onAbort = () => {
          if (forget(sessionId, promptId)) {
            entry.settle(null)
            deps.onSettled?.(sessionId, { kind: 'withdrawn', id: promptId, at: now(), promptKind: kind, line: prompt.line })
            changed(sessionId)
          }
        }
        options.signal.addEventListener('abort', onAbort, { once: true })
        const held = sessions.get(sessionId) ?? new Map<string, Entry>()
        held.set(promptId, entry)
        sessions.set(sessionId, held)
        changed(sessionId)
      })
  }

  /** The answers keyed by the question texts Claude sent, or a reason they cannot be used. */
  function readAnswers(entry: Entry, answers: Record<string, string | string[]>): Record<string, string | string[]> | string {
    const byShown = new Map(entry.questions.map((q) => [sanitise(q.question), q]))
    const out: Record<string, string | string[]> = {}
    for (const [shown, value] of Object.entries(answers)) {
      const question = byShown.get(shown)
      if (!question) return 'That answer is for a question Claude did not ask.'
      const valid = typeof value === 'string' || (Array.isArray(value) && value.every((v) => typeof v === 'string'))
      if (!valid) return 'An answer must be text, or a list of text for a multiple-choice question.'
      if (Array.isArray(value) && !question.multiSelect) return 'That question takes one answer.'
      out[question.question] = value
    }
    const visible = (text: string) => !!sanitise(text).trim()
    const answered = (value: string | string[] | undefined) =>
      typeof value === 'string' ? visible(value) : !!value?.length && value.every(visible)
    if (!entry.questions.every((q) => answered(out[q.question]))) return 'Answer every question to send.'
    return out
  }

  async function answer(sessionId: string, promptId: string, reply: PromptReply): Promise<AnswerResult> {
    const entry = sessions.get(sessionId)?.get(promptId)
    if (!entry) return refusal('That request is not waiting any more.', 404)
    const { kind, allowAlways } = entry.prompt
    const r = (reply ?? {}) as Record<string, unknown>

    let result: PermissionResult
    let mode: PermissionModeName | undefined
    let outcome: Pick<Extract<Receipt, { kind: 'answered' }>, 'result' | 'rule' | 'note' | 'answers'>
    if (typeof r.deny === 'string') {
      result = { behavior: 'deny', message: r.deny.trim() ? r.deny : DENIED }
      outcome = { result: 'denied', ...(r.deny.trim() ? { note: r.deny.trim() } : {}) }
    } else if (r.allow === 'once' || r.allow === 'always') {
      if (kind !== 'permission') return refusal('This request is answered another way.')
      if (r.allow === 'always' && !allowAlways) return refusal('Always allow is not available for this request.')
      result = { behavior: 'allow', updatedInput: entry.input, ...(r.allow === 'always' ? { updatedPermissions: entry.suggestions } : {}) }
      const rule = r.allow === 'always' ? ruleWords(entry.prompt.suggestions)?.rule : undefined
      outcome = { result: r.allow === 'always' ? 'always' : 'allowed', ...(rule ? { rule } : {}) }
    } else if (r.answers && typeof r.answers === 'object' && !Array.isArray(r.answers)) {
      if (kind !== 'question') return refusal('This request is not a question.')
      const answers = readAnswers(entry, r.answers as Record<string, string | string[]>)
      if (typeof answers === 'string') return refusal(answers)
      if (r.response !== undefined && typeof r.response !== 'string') return refusal('The response must be text.')
      result = { behavior: 'allow', updatedInput: { ...entry.input, answers, ...(r.response ? { response: r.response } : {}) } }
      outcome = { result: 'answered', answers: entry.questions.map((q): AnsweredQuestion => ({ ...(q.header ? { header: sanitise(q.header) } : {}), question: sanitise(q.question), values: [answers[q.question]!].flat() })) }
    } else if (r.plan === 'acceptEdits' || r.plan === 'default') {
      if (kind !== 'plan') return refusal('This request is not a plan.')
      result = { behavior: 'allow', updatedInput: entry.input }
      outcome = { result: 'allowed' }
      mode = r.plan
    } else {
      return refusal('Choose allow, deny or an answer.')
    }

    forget(sessionId, promptId)
    entry.settle(result)
    deps.onSettled?.(sessionId, { kind: 'answered', id: promptId, at: now(), promptKind: kind, line: entry.prompt.line, ...outcome })
    changed(sessionId)
    if (mode) await deps.setMode(sessionId, mode)
    return { ok: true }
  }

  return {
    canUseTool,
    answer,
    pending: (sessionId) => list(sessionId).map((e) => e.prompt),
    cancelAll(sessionId) {
      generation.set(sessionId, (generation.get(sessionId) ?? 0) + 1)
      const entries = list(sessionId)
      if (!entries.length) return []
      sessions.delete(sessionId)
      for (const entry of entries) entry.settle(null)
      changed(sessionId)
      return entries.map((e) => e.prompt)
    },
  }
}
