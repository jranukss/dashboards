import { useId, useState } from 'react'
import type { ChangeEventHandler, ReactNode } from 'react'
import { cx } from '../model'
import { Button } from '../atoms/Button'
import { Icon } from '../atoms/Icon'
import { Tag } from '../atoms/Tag'
import { TextArea } from '../atoms/TextArea'

type Kind = 'command' | 'edit' | 'read' | 'web' | 'plan' | 'other'

export interface PermissionCardProps {
  state?: 'pending' | 'allowed' | 'always' | 'denied' | 'cancelled' | 'lost' | 'unreadable'
  kind?: Kind
  /** Heading, e.g. "Run a command?". */
  title: string
  /** The question line shown in the receipt (C-ASK), e.g. Run `npm test`?. Default: title. */
  what?: string
  /** The tool's name, shown as a small tag ("Bash"). */
  tool?: string
  summary?: ReactNode
  code?: string
  path?: string
  diff?: { file: string; added?: number; removed?: number; lines: Array<{ t?: 'add' | 'del' | 'ctx'; n?: number; text: string }> }
  /** Claude's offered rule in words ("npm test in this project"). No rule: no Always allow button. */
  rule?: string
  /** Where Always allow saves it (C-PERM-6). */
  ruleScope?: string
  note?: string
  onNoteChange?: ChangeEventHandler<HTMLTextAreaElement>
  noteOpen?: boolean
  onNoteOpen?: () => void
  onAllow?: () => void
  onAlways?: () => void
  /** Plan cards: Start and ask before edits. */
  onAllowAsk?: () => void
  onDeny?: () => void
  disabled?: boolean
  allowLabel?: string
  denyLabel?: string
  busy?: boolean
  docked?: boolean
  time?: string
  children?: ReactNode
  id?: string
  className?: string
}

const icons = { command: 'terminal', edit: 'pen', read: 'file', web: 'external', plan: 'list', other: 'lock' } as const

/** A compact diff: the sign is text, so colour is never the only signal. */
function DiffView({ diff }: { diff: NonNullable<PermissionCardProps['diff']> }) {
  return (
    <div className="cc-diff mono-xs" tabIndex={0} role="region" aria-label={`Changes to ${diff.file}; use arrow keys to scroll`}>
      {diff.lines.map((l, i) => (
        <div key={i} className={cx('cc-diff__line', `cc-diff__line--${l.t ?? 'ctx'}`)}>
          <span className="cc-diff__n" aria-hidden="true">{l.n ?? ''}</span>
          <span className="cc-diff__sign">{l.t === 'add' ? '+' : l.t === 'del' ? '−' : ' '}</span>
          <span className="cc-diff__text">{l.text}</span>
        </div>
      ))}
    </div>
  )
}

function receiptText(state: string, plan: boolean, rule?: string, note?: string) {
  if (state === 'allowed') return plan ? 'Plan approved' : 'Allowed once'
  if (state === 'always') return `Always allowed: ${rule || 'this'}`
  if (state === 'denied') return (plan ? 'Kept planning' : 'Denied') + (note ? `: “${note}”` : '')
  if (state === 'lost') return 'Cancelled when the background helper stopped. Claude asks again when it continues.'
  if (state === 'unreadable') return "Command Center couldn't read this request, so it told Claude no."
  return 'Claude no longer needs this.'
}

/** Claude asks to use a tool, or to approve its plan. Pending cards dock above the composer; answered ones stay in the log as one line. Words: C-PERM, C-PLAN, C-ASK. */
export function PermissionCard(p: PermissionCardProps) {
  const state = p.state ?? 'pending'
  const kind: Kind = p.kind && p.kind in icons ? p.kind : 'other'
  const generated = useId()
  const id = p.id ?? generated
  const plan = kind === 'plan'
  const what = p.what || p.title
  const [noteOpen, setNoteOpen] = useState(!!p.noteOpen)

  if (state !== 'pending') {
    const msg = receiptText(state, plan, p.rule, p.note)
    const ok = state === 'allowed' || state === 'always'
    return (
      <div className={cx('cc-prompt', 'cc-prompt--receipt', `cc-prompt--${state}`, p.className)} role="group" aria-label={`${what} ${msg}`}>
        <span className="cc-prompt__ricon" aria-hidden="true">
          <Icon name={ok ? 'check' : state === 'denied' ? 'close' : state === 'cancelled' ? 'stop' : 'alert'} size={14} />
        </span>
        <div className="cc-prompt__rbody">
          <span className="cc-prompt__rline small"><b>{what}</b></span>
          <span className="cc-prompt__rmsg caption">{msg}</span>
        </div>
        {p.time ? <span className="cc-msg__time mono-xs">{p.time}</span> : null}
      </div>
    )
  }

  const blocked = p.busy || p.disabled
  const noteLabel = plan ? 'Tell Claude what to change' : 'Tell Claude what to do instead'
  const noteId = `${id}-note`
  return (
    <section className={cx('cc-card', 'cc-prompt', 'cc-prompt--permission', p.docked && 'cc-prompt--docked', p.className)} aria-labelledby={`${id}-t`} aria-describedby={`${id}-s`}>
      <div className="cc-prompt__head">
        <span className="cc-prompt__icon" aria-hidden="true"><Icon name={icons[kind]} size={16} /></span>
        <h3 id={`${id}-t`} className="cc-prompt__title heading" tabIndex={-1}>{p.title}</h3>
        {p.tool ? <Tag tone="outline" mono>{p.tool}</Tag> : null}
      </div>
      <div className="cc-prompt__scroll">
        <div id={`${id}-s`} className="cc-prompt__body">
          {p.summary ? <p className="cc-prompt__summary small">{p.summary}</p> : null}
          {p.code ? <pre className="cc-prompt__code mono" tabIndex={0} role="region" aria-label="Command; use arrow keys to scroll">{p.code}</pre> : null}
          {p.path ? <p className="cc-prompt__path mono-sm"><Icon name="file" size={12} />{p.path}</p> : null}
          {p.diff ? (
            <>
              <p className="cc-prompt__summary small">{`${p.diff.file}: ${p.diff.removed || 0} removed, ${p.diff.added || 0} added`}</p>
              <DiffView diff={p.diff} />
            </>
          ) : null}
          {p.children || null}
        </div>
        {noteOpen ? (
          <div className="cc-prompt__note">
            <label className="cc-prompt__notelabel small" htmlFor={noteId} style={{ fontWeight: 600 }}>
              {noteLabel}
              <span className="cc-field__hint caption"> (optional)</span>
            </label>
            <TextArea id={noteId} rows={2} value={p.note} onChange={p.onNoteChange} />
          </div>
        ) : (
          <button
            type="button"
            className="cc-link caption cc-focus cc-prompt__notelink"
            aria-expanded={false}
            aria-controls={noteId}
            onClick={() => {
              setNoteOpen(true)
              p.onNoteOpen?.()
              // The button goes away once the field is open, so focus follows it.
              requestAnimationFrame(() => document.getElementById(noteId)?.focus())
            }}
          >
            {noteLabel}
          </button>
        )}
      </div>
      <div className="cc-prompt__foot">
        {p.rule && !plan ? (
          <p id={`${id}-rule`} className="cc-prompt__rule caption">
            <b>{p.rule}</b>
            {p.ruleScope ? ` · saved in ${p.ruleScope}` : null}
          </p>
        ) : null}
        <div className="cc-prompt__actions">
          <Button variant="primary" icon="check" loading={p.busy} disabled={p.disabled} onClick={p.onAllow}>
            {p.allowLabel || (plan ? 'Start with Accept edits' : 'Allow once')}
          </Button>
          {plan ? (
            <Button variant="secondary" disabled={blocked} onClick={p.onAllowAsk}>Start and ask before edits</Button>
          ) : p.rule ? (
            <Button variant="secondary" disabled={blocked} onClick={p.onAlways} aria-describedby={`${id}-rule`}>Always allow</Button>
          ) : null}
          <Button variant="secondary" disabled={blocked} onClick={p.onDeny}>{p.denyLabel || (plan ? 'Keep planning' : 'Deny')}</Button>
        </div>
      </div>
    </section>
  )
}
