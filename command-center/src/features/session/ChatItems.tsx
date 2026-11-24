import { isValidElement, type ReactElement, type ReactNode } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { ChatItem } from '../../../shared/chat.ts'
import { ActivityGroup, type ActivityItem } from '../../ds/molecules/ActivityGroup'
import { ChatMessage } from '../../ds/molecules/ChatMessage'
import { CodeBlock } from '../../ds/molecules/CodeBlock'
import { SessionNote } from '../../ds/molecules/SessionNote'
import { entryTime } from '../drawer/entryTime'
import { durationText, errorLine } from './chatText'
import { RequestReceipt } from './Receipts.tsx'

const KIND: Record<string, NonNullable<ActivityItem['kind']>> = {
  Bash: 'run',
  Edit: 'edit',
  MultiEdit: 'edit',
  Write: 'edit',
  NotebookEdit: 'edit',
  Read: 'read',
  Grep: 'search',
  Glob: 'search',
  WebFetch: 'web',
  WebSearch: 'web',
}

const SAFE_LINK = /^(https?:|mailto:)/i

/** Claude's text is Juan's to read, not the page's to run: links open outside the window, images are not fetched, and raw HTML stays text (no rehype-raw). */
/** Claude's headings sit one level below the page's own: the session title is the only `h1`, and `######` stays `h6`. */
const lower = (level: 2 | 3 | 4 | 5 | 6) => {
  const Heading = `h${level}` as const
  return ({ children }: { children?: ReactNode }) => <Heading>{children}</Heading>
}

const components: Components = {
  h1: lower(2),
  h2: lower(3),
  h3: lower(4),
  h4: lower(5),
  h5: lower(6),
  h6: lower(6),
  a: ({ href, children }) =>
    href && SAFE_LINK.test(href) ? (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    ) : (
      <span>{children}</span>
    ),
  img: ({ alt }) => <span>{alt}</span>,
  table: ({ children }) => (
    <div role="region" tabIndex={0} aria-label="Table; use arrow keys to scroll">
      <table>{children}</table>
    </div>
  ),
  pre: ({ children }) => {
    const code = isValidElement(children) ? (children as ReactElement<{ className?: string; children?: ReactNode }>) : undefined
    const language = /language-(\S+)/.exec(code?.props.className ?? '')?.[1]
    return <CodeBlock code={String(code?.props.children ?? '').replace(/\n$/, '')} language={language} />
  },
}

export function Markdowned({ text }: { text: string }) {
  return (
    <Markdown remarkPlugins={[remarkGfm]} components={components}>
      {text}
    </Markdown>
  )
}

function activityOf(item: Extract<ChatItem, { kind: 'activity' }>): ActivityItem {
  return { id: item.id, kind: KIND[item.tool] ?? 'other', label: item.text, state: item.failed ? 'failed' : item.done ? 'done' : 'running' }
}

export interface ChatItemsProps {
  items: readonly ChatItem[]
  /** Epoch ms, for the times beside the messages (an older day shows its date). */
  now: number
  /** How many of the first items were read from an earlier run's transcript: the divider C-CHAT-4 sits above them. */
  earlierCount?: number
}

/**
 * The conversation of a session as rows (handoff session-page.md, "Components in order"): Juan's messages, Claude's text as markdown,
 * the steps between two messages as one group, the result line after a turn, and error and stopped rows. Queued and paused messages are
 * not part of the conversation until Claude takes them, so they are left out here; the composer shows them.
 */
export function ChatItems({ items, now, earlierCount = 0 }: ChatItemsProps) {
  const rows: ReactNode[] = []
  let steps: Extract<ChatItem, { kind: 'activity' }>[] = []
  const flush = () => {
    if (!steps.length) return
    rows.push(<ActivityGroup key={`steps:${steps[0].id}`} items={steps.map(activityOf)} time={entryTime(steps[0].at, now)} />)
    steps = []
  }
  items.forEach((item, i) => {
    if (i === 0 && earlierCount > 0) rows.push(<SessionNote key="earlier" kind="divider">Earlier in this conversation</SessionNote>)
    if (item.kind === 'activity') {
      steps.push(item)
      return
    }
    flush()
    switch (item.kind) {
      case 'you':
        if (!item.queued && !item.paused)
          rows.push(
            <ChatMessage key={item.id} from="you" time={entryTime(item.at, now)}>
              {item.text}
            </ChatMessage>,
          )
        break
      case 'claude':
        rows.push(
          <ChatMessage key={item.id} from="claude" variant="plain" streaming={item.streaming} time={entryTime(item.at, now)}>
            <Markdowned text={item.text} />
          </ChatMessage>,
        )
        break
      case 'result':
        if (item.interrupted) rows.push(<SessionNote key={item.id} kind="stopped">Stopped by you. Send a message to continue.</SessionNote>)
        else if (item.isError) rows.push(<SessionNote key={item.id} kind="error">{errorLine(item.error)}</SessionNote>)
        else rows.push(<SessionNote key={item.id} kind="result">{`Worked for ${durationText(item.durationMs)}`}</SessionNote>)
        break
      case 'error':
        rows.push(<SessionNote key={item.id} kind="error">{errorLine(item.text)}</SessionNote>)
        break
      case 'answered':
      case 'withdrawn':
      case 'cancelled':
        rows.push(<RequestReceipt key={item.id} item={item} time={entryTime(item.at, now)} />)
        break
      default:
        // `removed` and `pauseLifted` are signals for the page, never rows.
        break
    }
  })
  flush()
  return <>{rows}</>
}
