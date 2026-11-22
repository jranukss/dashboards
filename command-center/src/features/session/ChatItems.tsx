import { isValidElement, type ReactElement, type ReactNode } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { ChatItem } from '../../../shared/chat.ts'
import { ActivityGroup, type ActivityItem } from '../../ds/molecules/ActivityGroup'
import { ChatMessage } from '../../ds/molecules/ChatMessage'
import { CodeBlock } from '../../ds/molecules/CodeBlock'
import { SessionNote } from '../../ds/molecules/SessionNote'
import { entryTime } from '../drawer/entryTime'
import { durationText } from './durationText'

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

const LIMIT = /usage limit|rate limit|limit reached|hit your limit/i

const GENERIC = 'Claude stopped with an error.'

/** C-CHAT-6, or C-CHAT-7 when the reason is a usage limit (Claude's own limit text, and no promise to retry). */
function errorLine(reason: string): string {
  const bare = reason.trim().replace(/\.+$/, '')
  if (LIMIT.test(bare)) return `Claude stopped: ${bare}. It doesn't retry on its own.`
  if (`${bare}.` === GENERIC) return `${GENERIC} Send a message to continue.`
  return `Claude stopped with an error: ${bare}. Send a message to continue.`
}

const SAFE_LINK =/^(https?:|mailto:)/i

/** Claude's text is Juan's to read, not the page's to run: links open outside the window, images are not fetched, and raw HTML stays text (no rehype-raw). */
const components: Components = {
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

function Markdowned({ text }: { text: string }) {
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
        else if (item.isError) rows.push(<SessionNote key={item.id} kind="error">{errorLine(item.error ?? GENERIC)}</SessionNote>)
        else rows.push(<SessionNote key={item.id} kind="result">{`Worked for ${durationText(item.durationMs)}`}</SessionNote>)
        break
      case 'error':
        rows.push(<SessionNote key={item.id} kind="error">{errorLine(item.text)}</SessionNote>)
        break
      default:
        // `removed` and `pauseLifted` are signals for the page, never rows.
        break
    }
  })
  flush()
  return <>{rows}</>
}
