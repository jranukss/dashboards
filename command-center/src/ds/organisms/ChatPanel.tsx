import { useEffect, useId, useLayoutEffect, useRef, useState, type ChangeEventHandler, type KeyboardEvent, type ReactNode } from 'react'
import { cx } from '../model'
import { Button } from '../atoms/Button'
import { Icon } from '../atoms/Icon'
import { LiveDot } from '../atoms/LiveDot'
import { TextArea } from '../atoms/TextArea'
import { ChatMessage, type ChatMessageProps } from '../molecules/ChatMessage'

export interface ChatPanelMessage {
  from: NonNullable<ChatMessageProps['from']>
  time?: string
  text: ReactNode
  filed?: ChatMessageProps['filed']
  undone?: boolean
  onUndo?: () => void
  undoDisabled?: boolean
  undoTitle?: string
  failed?: boolean
  onRetry?: () => void
  final?: boolean
}

export interface ChatPanelProps {
  title?: string
  description?: string
  messages: ChatPanelMessage[]
  placeholder?: string
  hint?: string
  sendLabel?: string
  /** Set one per panel when a page shows two. */
  inputId?: string
  inputLabel?: string
  value?: string
  onChange?: ChangeEventHandler<HTMLTextAreaElement>
  onSend?: () => void
  /** Sending or replying: the composer is disabled and `busyText` shows at the end of the log. */
  busy?: boolean
  busyText?: string
  /** With `busy`, the text can still be typed; Send and Enter stay blocked until it ends (the draft for the next message). */
  typeWhileBusy?: boolean
  emptyText?: string
  /** Send stays disabled (Enter too) while true, with `sendTitle` as the button's `title`; the text can still be typed. */
  sendDisabled?: boolean
  sendTitle?: string
  /** No composer: a project task's transcript. */
  readOnly?: boolean
  /** How many of the lines that came with this render went in above the first (earlier messages loaded): they never count as a new message. Give 0 (the default) on any other render. */
  prepended?: number
  className?: string
}

/** How far from the end still counts as at the end, in px. */
const END_SLACK = 24

/** A conversation surface: heading, message log and one composer. Enter sends, Shift+Enter adds a line (Q-029). */
export function ChatPanel({
  title = 'Assistant',
  description,
  messages,
  placeholder = 'Write a message',
  hint = 'Enter sends · Shift+Enter for a new line',
  sendLabel = 'Send',
  inputId: given,
  inputLabel = 'Message',
  value,
  onChange,
  onSend,
  busy,
  busyText,
  typeWhileBusy,
  emptyText,
  sendDisabled,
  sendTitle,
  readOnly,
  prepended = 0,
  className,
}: ChatPanelProps) {
  const generated = useId()
  const inputId = given ?? `cc-chat-${generated}`
  const hintId = `${inputId}-hint`
  const composer = useRef<HTMLDivElement>(null)
  const refocus = useRef(false)
  const cannotSend = busy || sendDisabled || value?.trim() === ''

  const log = useRef<HTMLDivElement>(null)
  /** The log is scrolled to its end, so a new message scrolls it on; false once Juan scrolls up to read. */
  const atEnd = useRef(true)
  const seen = useRef(messages.length)
  const [unread, setUnread] = useState(false)

  const toEnd = () => {
    const el = log.current
    if (el) el.scrollTop = el.scrollHeight
    atEnd.current = true
  }

  const onScroll = () => {
    const el = log.current
    if (!el) return
    atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight <= END_SLACK
    if (atEnd.current) setUnread(false)
  }

  // A new message follows the end of the log, unless Juan scrolled up (then the pill offers the jump). His own message always does.
  useLayoutEffect(() => {
    // Lines the caller says went in above (earlier messages) are not new, whatever the last message looks like.
    const grew = messages.length - seen.current > prepended
    seen.current = messages.length
    if (atEnd.current || (grew && messages.at(-1)?.from === 'you')) toEnd()
    else if (grew) setUnread(true)
  }, [messages, busy, prepended])

  const jumpToEnd = () => {
    toEnd()
    setUnread(false)
    log.current?.focus()
  }

  const focusInput = () => composer.current?.querySelector('textarea')?.focus()

  // Focus stays in the composer after sending, also when the parent disabled it (busy) while Claude replied.
  // The wish to refocus lasts until the next thing typed, so a busy period the panel did not start never takes focus.
  useEffect(() => {
    if (!busy && refocus.current) {
      refocus.current = false
      focusInput()
    }
  }, [busy])

  const send = () => {
    onSend?.()
    refocus.current = true
    focusInput()
  }

  const change: ChangeEventHandler<HTMLTextAreaElement> = (e) => {
    refocus.current = false
    onChange?.(e)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return
    e.preventDefault()
    if (!cannotSend) send()
  }

  return (
    <section className={cx('cc-card', 'cc-chat', className)} aria-labelledby={`${inputId}-title`}>
      <div className="cc-chat__head">
        <h2 id={`${inputId}-title`} className="cc-chat__title heading">
          <span className="cc-chat__spark" aria-hidden="true">
            <Icon name="spark" size={16} />
          </span>
          {title}
        </h2>
        {description ? <p className="cc-chat__desc caption">{description}</p> : null}
      </div>
      <div className="cc-chat__logwrap">
        <div ref={log} className="cc-chat__log cc-focus" tabIndex={0} role="log" aria-label="Messages" aria-live="polite" onScroll={onScroll}>
          {messages.length === 0 && emptyText ? <p className="cc-chat__empty small">{emptyText}</p> : null}
          {messages.map(({ text, ...m }, i) => (
            <ChatMessage key={i} {...m}>{text}</ChatMessage>
          ))}
          {busy ? (
            <p className="cc-chat__busy caption">
              <LiveDot tone="progress" pulse />
              {busyText ?? (title === 'Claude' ? 'Claude is replying…' : 'Assistant is writing…')}
            </p>
          ) : null}
        </div>
        {unread ? (
          <Button size="sm" variant="secondary" icon="chevronDown" className="cc-chat__pill" onClick={jumpToEnd}>
            New message
          </Button>
        ) : null}
      </div>
      {readOnly ? null : (
        <div className="cc-chat__compose" ref={composer}>
          <label className="cc-sr" htmlFor={inputId}>{inputLabel}</label>
          <TextArea id={inputId} rows={2} placeholder={placeholder} className="cc-chat__input" disabled={busy && !typeWhileBusy} value={value} onChange={change} onKeyDown={onKeyDown} aria-describedby={hintId} />
          <div className="cc-chat__row">
            <Button variant="primary" icon="send" onClick={send} disabled={cannotSend && !(sendDisabled && sendTitle)} disabledReason={sendDisabled ? sendTitle : undefined}>{sendLabel}</Button>
            <span id={hintId} className="cc-chat__hint caption">{hint}</span>
          </div>
        </div>
      )}
    </section>
  )
}
