import { isValidElement, type ReactNode } from 'react'
import { cx } from '../model'
import { Button } from '../atoms/Button'
import { Icon } from '../atoms/Icon'

export interface ChatMessageProps {
  from?: 'you' | 'assistant' | 'claude' | 'tool'
  time?: string
  children?: ReactNode
  /** A filed note, shown as a green receipt. */
  filed?: { client: string; text: string }
  /** False hides Undo on a receipt that cannot be undone. */
  undo?: boolean
  undone?: boolean
  onUndo?: () => void
  /** Disables Undo (the server is unreachable); `undoTitle` says why (TR-022). */
  undoDisabled?: boolean
  undoTitle?: string
  /** Shows "Not sent" (with Try again when `onRetry` is given). */
  failed?: boolean
  onRetry?: () => void
  /** Claude's final message. */
  final?: boolean
  /** 'plain' (Claude only): no bubble, full width, markdown styling (session pages). */
  variant?: 'bubble' | 'plain'
  /** Text is still arriving: aria-busy. */
  streaming?: boolean
  /** Force the bubble to be a focusable scroll region; set automatically when the content holds a <pre>. */
  scrollable?: boolean
  className?: string
}

/** A code block can scroll sideways, so the bubble needs a tab stop and a name (axe scrollable-region-focusable). */
function hasCode(node: ReactNode, depth = 0): boolean {
  if (depth > 4 || node == null || typeof node !== 'object') return false
  if (Array.isArray(node)) return node.some((n) => hasCode(n, depth + 1))
  if (!isValidElement<{ children?: ReactNode }>(node)) return false
  return node.type === 'pre' || hasCode(node.props.children, depth + 1)
}

/**
 * One message in a conversation. The sender is visible text followed by a hidden "said:", so the message reads
 * "Claude · 14:02 said: …" (TR-005: the visible words come first). A tool step is one quiet line. With no children, only the
 * receipt shows (a second note filed by the same reply).
 */
export function ChatMessage({ from = 'assistant', time, children, filed, undo, undone, onUndo, undoDisabled, undoTitle, failed, onRetry, final, variant, streaming, scrollable, className }: ChatMessageProps) {
  if (from === 'tool') {
    return (
      <div className={cx('cc-msg', 'cc-msg--tool', 'caption', className)}>
        <Icon name="terminal" size={12} />
        <span>{children}</span>
        {time ? <span className="cc-msg__time mono-xs">{time}</span> : null}
      </div>
    )
  }
  const who = from === 'you' ? 'You' : from === 'claude' ? 'Claude' : 'Assistant'
  const bare = children == null
  const plain = variant === 'plain' && from === 'claude'
  return (
    <div className={cx('cc-msg', `cc-msg--${from}`, plain && 'cc-msg--plain', final && 'cc-msg--final', className)} aria-busy={streaming ? 'true' : undefined}>
      {bare ? null : (
        <>
          <span className="cc-msg__who caption">
            {final ? "Claude's final message" : who}
            {time ? ` · ${time}` : ''}
            <span className="cc-sr"> said:</span>
          </span>
          <div className={cx('cc-msg__bubble', 'small', plain && 'cc-prose')} {...(hasCode(children) || scrollable ? { tabIndex: 0, role: 'region', 'aria-label': `${from === 'you' ? 'Your' : `${who}'s`} message with code; use arrow keys to scroll` } : {})}>
            {children}
          </div>
        </>
      )}
      {failed ? (
        <span className="cc-msg__failed caption">
          <Icon name="alert" size={12} />
          Not sent
          {onRetry ? (
            <Button size="sm" variant="ghost" icon="refresh" onClick={onRetry}>
              Try again
            </Button>
          ) : null}
        </span>
      ) : null}
      {filed ? (
        <div className={cx('cc-msg__filed', 'caption', undone && 'cc-msg__filed--undone')}>
          <Icon name={undone ? 'undo' : 'check'} size={14} />
          <span>
            {undone ? (
              'Undone. '
            ) : (
              <>
                <b>Filed under {filed.client}: </b>
                {filed.text}
              </>
            )}
          </span>
        </div>
      ) : null}
      {filed && !undone && undo !== false ? (
        <Button size="sm" variant="ghost" icon="undo" className="cc-msg__undo" onClick={onUndo} disabled={undoDisabled && !undoTitle} disabledReason={undoDisabled ? undoTitle : undefined} aria-label={`Undo: ${filed.text}`}>
          Undo
        </Button>
      ) : null}
    </div>
  )
}
