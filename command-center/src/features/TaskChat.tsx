import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useStore } from '../state/store'
import type { Task } from '../state/types'
import { Button, Icon, Pulse, textareaClass } from '../components/ui'
import { ago, clock, cx } from '../lib/util'
import { openingPrompt } from '../lib/chatSim'

/** Where general-task conversations run. Sessions are tied to the folder they started in. */
export const CONVERSATIONS_FOLDER = 'C:\\Users\\Juan Ramirez\\Documents\\dashboards\\command-center\\data\\conversations'

/** Just enough formatting for chat replies: **bold**, `code` and > quotes. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <b key={i}>{part.slice(2, -2)}</b>
    ) : part.startsWith('`') && part.endsWith('`') ? (
      <code key={i} className="rounded bg-app px-1 font-mono text-[12.5px]">{part.slice(1, -1)}</code>
    ) : (
      part
    ),
  )
}

function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split('\n').map((line, i) =>
        line.startsWith('> ') ? (
          <span key={i} className="block border-l-2 border-line-2 pl-2.5 text-ink-2">{inline(line.slice(2))}</span>
        ) : (
          <span key={i} className={cx('block', !line && 'h-2')}>{inline(line)}</span>
        ),
      )}
    </>
  )
}

const stamp = (at: number) =>
  new Date(at).toDateString() === new Date().toDateString() ? clock(at) : `${new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${clock(at)}`

/** Conversation with Claude about a general task. It is kept, so you can come back to it later. */
export function TaskChat({ task }: { task: Task }) {
  const s = useStore()
  const chat = task.chat
  const [draft, setDraft] = useState('')
  const [starting, setStarting] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const count = chat?.messages.length ?? 0

  // Follow new messages, but not on open: you see the task first and scroll down to the conversation.
  const seen = useRef(count)
  useEffect(() => {
    if (count === seen.current && !chat?.replying) return
    seen.current = count
    endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [count, chat?.replying])

  const send = () => {
    if (!draft.trim() || chat?.replying) return
    s.sendChat(task.id, draft)
    setDraft('')
    setStarting(false)
  }

  const start = () => {
    setStarting(true)
    setDraft(openingPrompt(task))
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  const last = chat?.messages[chat.messages.length - 1]

  return (
    <section aria-labelledby="chat-h" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="chat-h" className="m-0 flex-1 text-sm font-bold">Conversation with Claude</h2>
        {chat && (
          <Button size="sm" className="min-h-9" title={`Runs claude --resume in ${CONVERSATIONS_FOLDER}`} onClick={() => s.toast(`Opening a terminal: claude --resume ${chat.sessionId.slice(0, 8)}…`, 'info')}>
            <Icon name="terminal" size={13} />
            Continue in terminal
          </Button>
        )}
      </div>

      {!chat && !starting && (
        <div className="flex flex-col items-start gap-2.5 rounded-xl border border-dashed border-line-2 p-4">
          <span className="text-sm text-ink-2">Need to think it through, draft a message, or learn something first? Talk to Claude about this task. The conversation is saved here so you can come back to it.</span>
          <Button variant="primary" onClick={start}>
            <Icon name="chat" size={14} />
            Talk to Claude about this
          </Button>
        </div>
      )}

      {chat && (
        <>
          <span className="text-xs text-muted">
            Saved · session {chat.sessionId.slice(0, 8)} · started {ago(chat.startedAt, s.now)}
            {last && !chat.replying ? ` · last message ${ago(last.at, s.now)}` : ''}
          </span>
          <ol aria-label="Messages" className="m-0 flex list-none flex-col gap-3 p-0">
            {chat.messages.map((m, i) => (
              <li key={i} className={cx('flex flex-col gap-1', m.role === 'you' ? 'items-end' : 'items-start')}>
                <span className="px-1 text-[11px] text-muted">{m.role === 'you' ? 'You' : 'Claude'} · {stamp(m.at)}</span>
                <div className={cx('max-w-[92%] rounded-xl px-3.5 py-2.5 text-[13.5px] leading-relaxed', m.role === 'you' ? 'rounded-br-sm bg-accent-tint text-ink' : 'rounded-bl-sm border border-line bg-surface text-[#2A2D35]')}>
                  <Rich text={m.text} />
                </div>
              </li>
            ))}
            {chat.replying && (
              <li className="flex items-center gap-2 text-[13px] text-accent-ink" role="status">
                <Pulse />
                Claude is replying…
              </li>
            )}
          </ol>
        </>
      )}

      {(chat || starting) && (
        <div className="flex flex-col gap-2">
          <label htmlFor="chat-input" className="sr-only">Message Claude</label>
          <textarea
            id="chat-input"
            ref={inputRef}
            rows={starting ? 4 : 2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send()
              }
            }}
            placeholder={chat ? 'Reply to Claude' : 'What do you want help with?'}
            className={textareaClass}
          />
          <div ref={endRef} className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={send} disabled={!draft.trim() || !!chat?.replying}>
              <Icon name="send" size={13} />
              {chat ? 'Send' : 'Start conversation'}
            </Button>
            {starting && !chat && (
              <Button variant="ghost" onClick={() => { setStarting(false); setDraft('') }}>Cancel</Button>
            )}
            <span className="text-xs text-muted">Enter sends · Shift+Enter for a new line</span>
          </div>
        </div>
      )}
    </section>
  )
}
