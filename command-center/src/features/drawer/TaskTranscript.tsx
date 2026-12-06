import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ClaudeSession, Task } from '../../../shared/model.ts'
import { useSession } from '../../data/cache.ts'
import { fetchTranscript } from '../../data/api.ts'
import type { TranscriptLine } from '../../data/api.ts'
import { useLiveReadings } from '../../data/live.ts'
import { Button } from '../../ds/atoms/Button'
import { ChatPanel } from '../../ds/organisms/ChatPanel'
import { DEFAULT_MODEL, ALIASES } from '../session/useSessionControls.ts'
import { entryTime } from './entryTime.ts'

/** How often the open conversation asks for what was added: a new message shows within this (R-CL-24). */
export const TRANSCRIPT_POLL_MS = 2000

const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })

/** The lines held, and how many of those the last change added above the first (earlier messages), which are not new to the log. */
interface Held {
  lines: ReadonlyMap<number, TranscriptLine>
  prepended: number
}

/**
 * The held lines with a page merged in. The same object when nothing changed, so the log is not redrawn for nothing. `above` says the
 * page is an earlier one: its new lines are counted as added above, never as new messages.
 */
function merged(held: Held, page: readonly TranscriptLine[], above = false): Held {
  if (page.every((l) => held.lines.get(l.i)?.text === l.text && held.lines.get(l.i)?.from === l.from)) return held
  const lines = new Map(held.lines)
  const added = page.filter((l) => !lines.has(l.i)).length
  for (const l of page) lines.set(l.i, l)
  return { lines, prepended: above ? added : 0 }
}

/**
 * The conversation of a task's Claude session (R-CL-24, R-CL-33): what Juan and Claude said and one quiet line per tool step,
 * newest page first with "Show earlier messages" for the rest. It reads again while the drawer is open, so new lines appear without
 * a reload; the log keeps its place when Juan scrolled up (ChatPanel). When Claude ended its turn, its last message is the final one.
 */
export function SessionConversation({ task, atConversation }: { task: Task; atConversation: boolean }) {
  const [held, setHeld] = useState<Held>({ lines: new Map(), prepended: 0 })
  const [loaded, setLoaded] = useState(false)
  const [missing, setMissing] = useState(false)
  const [loadingEarlier, setLoadingEarlier] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  /** The log's height and offset before earlier lines were added: the lines Juan was reading stay where they were. */
  const keep = useRef<{ height: number; top: number }>(undefined)
  const activityAt = useLiveReadings().get(task.id)?.entry.lastActivityAt
  const id = task.id

  // The newest page now, whenever the task or its live entry changes, and on a timer while the drawer is open.
  useEffect(() => {
    let current = true
    const read = () =>
      void fetchTranscript(id).then((page) => {
        if (!current || !page) return
        setLoaded(true)
        setMissing(page.missing)
        setHeld((now) => merged(now, page.lines))
      })
    read()
    const timer = setInterval(read, TRANSCRIPT_POLL_MS)
    return () => {
      current = false
      clearInterval(timer)
    }
  }, [id, task.rev, activityAt])

  // Open conversation lands on the conversation: scrolled into view, focus on its log.
  useEffect(() => {
    if (!atConversation || !loaded) return
    const log = root.current?.querySelector<HTMLElement>('[role="log"]')
    log?.scrollIntoView({ block: 'center' })
    log?.focus({ preventScroll: true })
  }, [atConversation, loaded])

  const lines = useMemo(() => [...held.lines.values()].sort((a, b) => a.i - b.i), [held.lines])
  const first = lines[0]?.i ?? 0
  const final = task.status === 'review' && lines.at(-1)?.from === 'claude'
  const messages = useMemo(
    () => lines.map((l, n) => ({ from: l.from, time: l.from === 'tool' ? undefined : clock(l.at), text: l.text, final: final && n === lines.length - 1 })),
    [lines, final],
  )

  // Earlier lines went in above the ones being read: put the log back where it was, and give it the focus the button had.
  useLayoutEffect(() => {
    const log = root.current?.querySelector<HTMLElement>('[role="log"]')
    const was = keep.current
    if (!log || !was) return
    keep.current = undefined
    log.scrollTop = log.scrollHeight - was.height + was.top
    log.focus({ preventScroll: true })
  }, [first])

  async function showEarlier() {
    const log = root.current?.querySelector<HTMLElement>('[role="log"]')
    setLoadingEarlier(true)
    const page = await fetchTranscript(id, first)
    setLoadingEarlier(false)
    if (!page) return
    keep.current = log ? { height: log.scrollHeight, top: log.scrollTop } : undefined
    setHeld((now) => merged(now, page.lines, true))
  }

  if (missing) {
    return (
      <p role="status" className="caption text-muted">
        The conversation isn&apos;t available: Claude&apos;s transcript for this session is gone.
      </p>
    )
  }
  return (
    <div ref={root} className="flex flex-col gap-2">
      {first > 0 && (
        <Button variant="ghost" size="sm" loading={loadingEarlier} onClick={() => void showEarlier()}>
          Show earlier messages
        </Button>
      )}
      <ChatPanel title="Conversation" inputId="cc-session-log" emptyText={loaded ? 'Nothing said in this session yet.' : 'Loading the conversation…'} messages={messages} prepended={held.prepended} readOnly />
    </div>
  )
}

const MODE_NAMES: Record<ClaudeSession['permissionMode'], string> = { default: 'Ask', acceptEdits: 'Accept edits', auto: 'Auto', plan: 'Plan' }
const VIEW_NAMES: Record<ClaudeSession['view'], string> = { chat: 'Chat', terminal: 'Terminal' }

/** The model as the composer's pill names it: an alias by its label, the default by its wording, anything else as stored. */
const modelName = (model: string | undefined): string => (model ? (ALIASES.find((a) => a.value === model)?.label ?? model) : DEFAULT_MODEL.label)

/**
 * Folder, view, permissions, model and when it started. An app session's come from its record in the client cache (product
 * `changes-to-v1.md`), so a rename or a mode change elsewhere shows here; until the record is there only the task's own rows show.
 * A v1 background run keeps Folder, Runs in, Model and Started. There is no Unlink: linking is Claude's, not Juan's (Q-031).
 */
export function SessionDetails({ task, now }: { task: Task; now: number }) {
  const { session } = task
  const record = useSession(session?.appSessionId ?? '')
  if (!session) return null
  const started: [string, string] = ['Started', entryTime(session.startedAt, now)]
  let rows: Array<[string, string]>
  if (session.kind !== 'app') rows = [['Folder', session.folder], ['Runs in', 'The background'], ['Model', session.model ?? 'Not known yet'], started]
  else if (!record) rows = [['Folder', session.folder], started]
  else rows = [['Folder', record.cwd || session.folder], ['View', VIEW_NAMES[record.view]], ['Permissions', MODE_NAMES[record.permissionMode]], ['Model', modelName(record.model)], started]
  return (
    <section aria-label="Session" className="flex flex-col gap-2">
      <h3 className="small m-0 font-semibold">Session</h3>
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {rows.map(([term, value]) => (
          <div key={term} className="contents">
            <dt className="small text-muted">{term}</dt>
            <dd className={`small m-0 min-w-0 break-all ${term === 'Folder' ? 'mono-sm' : ''}`}>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
