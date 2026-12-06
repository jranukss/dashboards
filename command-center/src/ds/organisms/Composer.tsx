import { useId, useRef, type ChangeEventHandler, type KeyboardEvent, type KeyboardEventHandler, type ReactNode } from 'react'
import { cx } from '../model'
import { Button } from '../atoms/Button'
import { Icon } from '../atoms/Icon'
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
  /** Messages Claude has not read yet and will not start on by itself (C-CHAT-24 to C-CHAT-34). Shown first, oldest first; `queued` rows follow. A message that moves between the two lists keeps its row (same `id`), so an open edit box and focus survive. `sendError` is the reason only ("the helper is not reachable"); the component writes "Couldn't send: ‹reason›. Press Send to try again." (C-CHAT-29). `busy` disables that row's buttons while a press settles. */
  paused?: Array<{ id: string; text: string; sendError?: string; busy?: boolean }>
  queued?: Array<{ id: string; text: string; busy?: boolean }>
  onSendPaused?: (id: string) => void
  onRemovePaused?: (id: string) => void
  onRemoveQueued?: (id: string) => void
  /** Edit on a paused or a queued row (one handler for both). */
  onEdit?: (id: string) => void
  /** Resume and Remove all on the paused line (C-CHAT-27, C-CHAT-31); the line shows only while `paused` has rows and the composer is not read-only. */
  onResume?: () => void
  onRemoveAllPaused?: () => void
  /** The press on its way: that button shows its spinner and the other one is off. */
  pausedBusy?: 'resume' | 'removeAll'
  /** `all`: helper unreachable (C-CHAT-15): every row button, Resume, Remove all and Save are off. `send`: folder missing or switching (C-CHAT-16, C-CHAT-17): Send and Resume are off. The reason shown is the composer's `disabledReason`. */
  pausedDisabled?: { all?: boolean; send?: boolean }
  /** The row being edited, in place (C-CHAT-28). Its kind (paused or queued) follows the list that holds `id`. While set, Resume, Remove all and the other rows' Edit are off with "Save or cancel your edit first." (C-CHAT-30). Save is off while `text` is blank. Enter saves, Shift+Enter adds a line, Escape cancels (handled inside the box). The app moves focus into the box and back to the row's Edit. */
  editing?: { id: string; text: string; busy?: boolean }
  onEditChange?: ChangeEventHandler<HTMLTextAreaElement>
  onEditSave?: () => void
  onEditCancel?: () => void
  /** A short line above the rows, e.g. "Claude already has this message." (C-CHAT-33). Plain text, not a live region: the app announces it once through SessionLog `status` and clears it after 5 s. */
  note?: string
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

const NAME_CHARS = 60
const HOLD_TEXT = 'Save or cancel your edit first.'

/** The row group's name carries the message: its first 60 characters, "…" when cut. */
function cut(text: string) {
  return text.length > NAME_CHARS ? `${text.slice(0, NAME_CHARS)}…` : text
}

/**
 * The session's message box: input, permission-mode pill, model pill, Send or Queue message, Stop, and the paused and queued messages above it.
 * Enter sends, Shift+Enter adds a line, and Enter that confirms an IME composition never sends (Q-029). The box grows to 220px, then scrolls.
 */
export function Composer(p: ComposerProps) {
  const generated = useId()
  const id = p.inputId ?? generated
  const whyId = `${id}-why`
  const hintId = `${id}-hint`
  const holdId = `${id}-hold`
  const keysId = `${id}-editkeys`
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
  const paused = p.paused ?? []
  const editing = p.editing
  const off = p.pausedDisabled ?? {}
  const nPaused = paused.length
  const rows = [
    ...paused.map((row) => ({ kind: 'paused' as const, row, sendError: row.sendError })),
    ...queued.map((row) => ({ kind: 'queued' as const, row, sendError: undefined })),
  ]
  const canSave = !!editing && editing.text.trim() !== '' && !off.all
  const listName = nPaused && queued.length ? 'Queued and paused messages' : nPaused ? 'Paused messages' : 'Queued messages'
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

  const onEditKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229) {
      e.preventDefault()
      if (canSave) p.onEditSave?.()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      p.onEditCancel?.()
    }
  }
  const pausedLine =
    nPaused && !p.readOnly ? (
      <div className="cc-composer__pline small">
        <Icon name="pause" size={14} />
        <span className="cc-composer__ptext">
          {nPaused > 1
            ? `Claude hasn't read these ${nPaused} messages yet. They go in order after your next message, or press Resume.`
            : "Claude hasn't read this message yet. It goes after your next message, or press Resume."}
        </span>
        <span className="cc-composer__pbtns">
          <Button
            size="sm"
            variant="secondary"
            className="cc-composer__act"
            loading={p.pausedBusy === 'resume'}
            disabled={!!off.all || !!off.send || !!editing || (!!p.pausedBusy && p.pausedBusy !== 'resume')}
            aria-label={nPaused > 1 ? `Resume: send ${nPaused} paused messages in order` : 'Resume: send the paused message'}
            aria-describedby={editing ? holdId : off.all || off.send ? whyId : undefined}
            onClick={p.onResume}
          >
            Resume
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="cc-composer__act"
            loading={p.pausedBusy === 'removeAll'}
            disabled={!!off.all || !!editing || (!!p.pausedBusy && p.pausedBusy !== 'removeAll')}
            aria-label={nPaused > 1 ? `Remove all: remove ${nPaused} paused messages` : 'Remove all: remove the paused message'}
            aria-describedby={editing ? holdId : off.all ? whyId : undefined}
            onClick={p.onRemoveAllPaused}
          >
            Remove all
          </Button>
        </span>
      </div>
    ) : null

  return (
    <div ref={root} className={cx('cc-composer', disabled && 'cc-composer--disabled', p.className)}>
      {rows.length ? (
        <div className="cc-composer__queue">
          {pausedLine}
          {editing ? (
            <p id={holdId} className="cc-composer__hold caption">
              <Icon name="lock" size={12} />
              {HOLD_TEXT}
            </p>
          ) : null}
          {p.note ? <p className="cc-composer__note small">{p.note}</p> : null}
          <ul className="cc-composer__qlist" aria-label={listName}>
            {rows.map(({ kind, row, sendError }) => {
              const isPaused = kind === 'paused'
              const label = isPaused ? 'Paused' : 'Queued'
              const tag = <Tag tone={isPaused ? 'warning' : 'neutral'} icon={isPaused ? 'pause' : 'clock'}>{label}</Tag>
              const mine = editing?.id === row.id
              const errId = `${id}-err-${row.id}`
              return (
                <li key={row.id} className={cx('cc-composer__qitem', 'small', isPaused ? 'cc-composer__qitem--paused' : 'cc-composer__qitem--queued', mine && 'cc-composer__qitem--editing')}>
                  <div role="group" aria-label={`${label}: ${cut(row.text)}`} className="cc-composer__qin">
                    {mine ? (
                      <div className="cc-composer__edit">
                        <div className="cc-composer__edithead">
                          {tag}
                          <label className="caption" htmlFor={`${id}-edit`}>
                            Editing message
                          </label>
                        </div>
                        <TextArea
                          id={`${id}-edit`}
                          rows={2}
                          className="cc-composer__editbox"
                          value={editing.text}
                          onChange={p.onEditChange}
                          onKeyDown={onEditKeyDown}
                          aria-label={isPaused ? 'Edit paused message' : 'Edit queued message'}
                          aria-describedby={keysId}
                        />
                        <p id={keysId} className="cc-composer__hint caption">
                          Enter saves · Shift+Enter for a new line · Esc cancels
                        </p>
                        <div className="cc-composer__acts">
                          <Button size="sm" variant="primary" className="cc-composer__act" loading={!!editing.busy} disabled={!canSave} onClick={p.onEditSave}>
                            Save
                          </Button>
                          <Button size="sm" variant="ghost" className="cc-composer__act" disabled={!!editing.busy} onClick={p.onEditCancel}>
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="cc-composer__row">
                        <div className="cc-composer__head">
                          {tag}
                          <span className="cc-composer__qtext">{row.text}</span>
                        </div>
                        {p.readOnly ? null : (
                          <div className="cc-composer__acts">
                            {isPaused ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                className="cc-composer__act"
                                disabled={!!off.all || !!off.send || !!row.busy}
                                aria-describedby={cx(sendError && errId, off.all || off.send ? whyId : false) || undefined}
                                onClick={() => p.onSendPaused?.(row.id)}
                              >
                                Send
                              </Button>
                            ) : null}
                            {p.onEdit ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="cc-composer__act"
                                disabled={!!off.all || !!editing || !!row.busy}
                                aria-describedby={editing ? holdId : off.all ? whyId : undefined}
                                onClick={() => p.onEdit?.(row.id)}
                              >
                                Edit
                              </Button>
                            ) : null}
                            <Button
                              size="sm"
                              variant="ghost"
                              className="cc-composer__act"
                              disabled={!!off.all || !!row.busy}
                              aria-describedby={off.all ? whyId : undefined}
                              onClick={() => (isPaused ? p.onRemovePaused?.(row.id) : p.onRemoveQueued?.(row.id))}
                            >
                              Remove
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                    {sendError ? (
                      <p id={errId} className="cc-composer__err small">
                        <Icon name="alert" size={14} />
                        {`Couldn't send: ${sendError}. Press Send to try again.`}
                      </p>
                    ) : null}
                  </div>
                </li>
              )
            })}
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
