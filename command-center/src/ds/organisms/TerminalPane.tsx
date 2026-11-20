import { Fragment, useId } from 'react'
import type { ReactNode } from 'react'
import { cx } from '../model'
import { Button } from '../atoms/Button'
import { Icon } from '../atoms/Icon'
import { Kbd } from '../atoms/Kbd'

export interface TerminalPaneProps {
  state?: 'connecting' | 'live' | 'exited' | 'reconnecting' | 'failed'
  /** xterm.js mounts here. */
  children?: ReactNode
  /** Two key combinations joined by ' or ', shown in the bar. Default 'Ctrl+] or Ctrl+['; pass 'Cmd+] or Cmd+[' on a Mac. */
  leaveKey?: string
  /** The screen's accessible description (C-TERM-5). Default the Control wording; pass the Command one on a Mac. */
  keysDescription?: string
  exitCode?: number
  reason?: string
  onRestart?: () => void
  onRetry?: () => void
  onCopy?: () => void
  copyDisabled?: boolean
  pasteHint?: string
  /** The frame's accessible name. Default "Claude terminal". */
  label?: string
  id?: string
  className?: string
}

const SCREEN_NAME = 'Terminal input and output'
const CONTROL_KEYS = 'Press Control plus right bracket or Control plus left bracket to leave.'

/** The frame around the xterm.js terminal: a bar with the keys that leave it, the screen, a status line and a hint. The app mounts xterm into `children`. */
export function TerminalPane({ state = 'live', children, leaveKey = 'Ctrl+] or Ctrl+[', keysDescription = CONTROL_KEYS, exitCode, reason, onRestart, onRetry, onCopy, copyDisabled, pasteHint, label = 'Claude terminal', id, className }: TerminalPaneProps) {
  const generated = useId()
  const base = id ?? generated
  const combos = leaveKey.split(' or ')
  const spinner = <span className="cc-spin" aria-hidden="true" style={{ width: 14, height: 14 }} />
  let status: ReactNode = null
  if (state === 'connecting') {
    status = <div className="cc-term__status small" role="status">{spinner}Starting Claude…</div>
  } else if (state === 'reconnecting') {
    status = <div className="cc-term__status small" role="status">{spinner}{reason || 'Reconnecting to Claude…'}</div>
  } else if (state === 'exited') {
    status = (
      <div className="cc-term__status small" role="status">
        <Icon name="stop" size={14} />
        <span>Claude Code exited{exitCode != null ? ` (code ${exitCode})` : ''}. Start again continues this conversation.</span>
        <Button size="sm" variant="primary" icon="play" onClick={onRestart}>Start again</Button>
      </div>
    )
  } else if (state === 'failed') {
    status = (
      <div className="cc-term__status cc-term__status--failed small" role="alert">
        <Icon name="alert" size={14} />
        <span>{reason || "Couldn't connect to the terminal."}</span>
        <Button size="sm" variant="secondary" icon="refresh" onClick={onRetry}>Try again</Button>
      </div>
    )
  }
  return (
    <section className={cx('cc-term', `cc-term--${state}`, className)} aria-label={label}>
      <div className="cc-term__bar">
        <span className="cc-term__leave caption">
          {combos.map((k, i) => (
            <Fragment key={i}>
              {i ? ' or ' : null}
              <Kbd>{k}</Kbd>
            </Fragment>
          ))}
          {' moves focus out of the terminal'}
        </span>
        <Button size="sm" variant="ghost" icon="copy" onClick={onCopy} disabledReason={copyDisabled ? 'Select text in the terminal first' : undefined}>
          Copy selection
        </Button>
      </div>
      <div className="cc-term__screen" role="group" aria-label={SCREEN_NAME} aria-describedby={`${base}-keys`}>
        {children}
      </div>
      <span id={`${base}-keys`} className="cc-sr">{keysDescription}</span>
      {status}
      <p className="cc-term__hint caption">{pasteHint || 'Copy: select text, then Ctrl Shift C · Paste: Ctrl Shift V'}</p>
    </section>
  )
}
