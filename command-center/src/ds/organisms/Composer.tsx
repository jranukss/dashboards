import { useId, useRef, type ChangeEventHandler, type KeyboardEvent, type KeyboardEventHandler, type ReactNode } from 'react'
import { cx } from '../model'
import { Button } from '../atoms/Button'
import { Icon } from '../atoms/Icon'
import { IconButton } from '../atoms/IconButton'
import { Tag } from '../atoms/Tag'
import { TextArea } from '../atoms/TextArea'
import { Menu } from '../molecules/Menu'

export type PermissionMode = 'default' | 'acceptEdits' | 'auto' | 'plan'

export interface ComposerProps {
  value?: string
  onChange?: ChangeEventHandler<HTMLTextAreaElement>
  onSend?: () => void
  onStop?: () => void
  onKeyDown?: KeyboardEventHandler<HTMLTextAreaElement>
  working?: boolean
  waiting?: boolean
  readOnly?: boolean
  /** Why typing is off; shown above the box and linked to it (TR-024). */
  disabledReason?: ReactNode
  disabledAction?: ReactNode
  mode?: PermissionMode
  onModeChange?: (mode: PermissionMode) => void
  models?: Array<{ value: string; label: string; desc?: string }>
  model?: string
  onModelChange?: (model: string) => void
  queued?: Array<{ id: string; text: string }>
  onRemoveQueued?: (id: string) => void
  /** General conversations: replaces the permission pill with a fixed Read-only tag (C-SES-10). */
  lockedMode?: { label: string; description: string }
  placeholder?: string
  hint?: string | null
  sendLabel?: string
  inputId?: string
  inputLabel?: string
  className?: string
}

/** Exactly these four (TQ-016 = A): there is no way to skip permissions. */
const MODES: Array<{ value: PermissionMode; label: string; desc: string }> = [
  { value: 'default', label: 'Ask', desc: 'Claude asks before it edits a file or runs a command.' },
  { value: 'acceptEdits', label: 'Accept edits', desc: 'Claude edits files in this folder without asking. It asks before anything else.' },
  { value: 'auto', label: 'Auto', desc: 'Claude edits and runs commands without asking, and checks each step for risk first.' },
  { value: 'plan', label: 'Plan', desc: 'Claude only reads and plans. It shows you the plan before it changes anything.' },
]

const WORDS_SHOWN = 4

/** "Remove queued message: first four words…" (the ellipsis only when words were cut). */
function removeName(text: string) {
  const words = text.split(' ')
  return `Remove queued message: ${words.slice(0, WORDS_SHOWN).join(' ')}${words.length > WORDS_SHOWN ? '…' : ''}`
}

/**
 * The session's message box: input, permission-mode pill, model pill, Send or Queue message, Stop, and the queue above it.
 * Enter sends, Shift+Enter adds a line, and Enter that confirms an IME composition never sends (Q-029). The box grows to 220px, then scrolls.
 */
export function Composer(p: ComposerProps) {
  const generated = useId()
  const id = p.inputId ?? generated
  const whyId = `${id}-why`
  const hintId = `${id}-hint`
  const root = useRef<HTMLDivElement>(null)
  const disabled = !!p.disabledReason || !!p.readOnly
  const working = !!p.working
  const hint =
    p.hint !== undefined
      ? p.hint
      : p.lockedMode && !disabled
        ? p.lockedMode.description
        : disabled
          ? null
          : working
            ? 'Enter queues your message · Stop interrupts Claude'
            : p.waiting
              ? 'Answer the request above first, or your message waits in the queue.'
              : 'Enter sends · Shift+Enter for a new line'
  const mode = MODES.find((m) => m.value === (p.mode ?? 'default')) ?? MODES[0]
  const models = p.models ?? []
  const model = models.find((m) => m.value === p.model) ?? models[0]
  const queued = p.queued ?? []
  const canSend = !disabled && !!p.value?.trim()

  const send = () => {
    if (!canSend) return
    p.onSend?.()
    root.current?.querySelector<HTMLTextAreaElement>('.cc-composer__input')?.focus()
  }
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    p.onKeyDown?.(e)
    if (e.defaultPrevented || e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return
    e.preventDefault()
    send()
  }

  return (
    <div ref={root} className={cx('cc-composer', disabled && 'cc-composer--disabled', p.className)}>
      {queued.length ? (
        <div className="cc-composer__queue" role="group" aria-label="Queued messages">
          <span className="cc-composer__qhead caption">
            <Icon name="clock" size={12} />
            Queued
          </span>
          <ul className="cc-composer__qlist">
            {queued.map((q) => (
              <li key={q.id} className="cc-composer__qitem small">
                <span className="cc-composer__qtext">{q.text}</span>
                <IconButton icon="close" label={removeName(q.text)} size="sm" variant="ghost" onClick={() => p.onRemoveQueued?.(q.id)} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {p.disabledReason ? (
        <div id={whyId} className="cc-composer__why small">
          <Icon name="alert" size={14} />
          <span>{p.disabledReason}</span>
          {p.disabledAction}
        </div>
      ) : null}
      <label className="cc-sr" htmlFor={id}>
        {p.inputLabel ?? 'Message to Claude'}
      </label>
      <TextArea
        id={id}
        rows={2}
        className="cc-composer__input"
        placeholder={p.placeholder ?? (disabled ? '' : 'Message Claude')}
        disabled={disabled}
        value={p.value}
        onChange={p.onChange}
        onKeyDown={onKeyDown}
        aria-describedby={cx(p.disabledReason ? whyId : false, hint ? hintId : false) || undefined}
      />
      <div className="cc-composer__bar">
        <div className="cc-composer__pills">
          {p.lockedMode ? (
            <Tag tone="outline" icon="lock" title={p.lockedMode.description}>
              {p.lockedMode.label}
            </Tag>
          ) : p.onModeChange ? (
            <Menu
              label={mode.label}
              icon="lock"
              showLabel
              triggerLabel={`${mode.label}, permission mode`}
              variant="secondary"
              size="sm"
              placement="up"
              disabled={disabled}
              triggerClassName="cc-pill"
              items={[
                { heading: 'Permissions' },
                ...MODES.map((m) => ({ label: m.label, desc: m.desc, checked: m.value === mode.value, onSelect: () => p.onModeChange?.(m.value) })),
              ]}
            />
          ) : p.mode !== undefined ? (
            // Nothing here changes the mode (a page that has not wired it yet): show it as text, never as a control that does nothing.
            <Tag tone="outline" icon="lock" title={mode.desc}>
              {mode.label}
              <span className="cc-sr">, permission mode</span>
            </Tag>
          ) : null}
          {model && p.onModelChange ? (
            <Menu
              label={model.label}
              triggerLabel={`${model.label}, model`}
              variant="secondary"
              size="sm"
              placement="up"
              disabled={disabled}
              triggerClassName="cc-pill"
              items={[
                { heading: 'Model' },
                ...models.map((m) => ({ label: m.label, desc: m.desc, checked: m.value === model.value, onSelect: () => p.onModelChange?.(m.value) })),
              ]}
            />
          ) : null}
        </div>
        <div className="cc-composer__send">
          {working ? (
            <Button variant="secondary" icon="stop" onClick={p.onStop}>
              Stop
            </Button>
          ) : null}
          <Button variant="primary" icon="send" onClick={send} disabled={!canSend}>
            {working ? 'Queue message' : (p.sendLabel ?? 'Send')}
          </Button>
        </div>
      </div>
      {hint ? (
        <p id={hintId} className="cc-composer__hint caption">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
