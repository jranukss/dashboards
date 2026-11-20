import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import type { IconName } from '../icons'
import { cx } from '../model'
import { Button } from '../atoms/Button'
import { Icon } from '../atoms/Icon'

export interface StartupNoticeProps {
  title: string
  children?: ReactNode
  /** A longer reason, in a focusable box that scrolls. */
  reason?: string
  logPath?: string
  onCopyPath?: () => void
  /** The buttons; focus starts on the first one, so put Try again first. */
  actions?: ReactNode
  icon?: IconName
  className?: string
}

/** A whole-window notice that does not need the app to load (the background helper serves the app). */
export function StartupNotice({ title, children, reason, logPath, onCopyPath, actions, icon = 'alert', className }: StartupNoticeProps) {
  const actionsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    actionsRef.current?.querySelector<HTMLElement>('button, a')?.focus()
  }, [])
  return (
    <main className={cx('cc-notice', className)}>
      <div className="cc-card cc-notice__card">
        <span className="cc-notice__icon" aria-hidden="true">
          <Icon name={icon} size={20} />
        </span>
        <h1 className="cc-notice__title title">{title}</h1>
        {children ? <p className="cc-notice__text small">{children}</p> : null}
        {reason ? (
          <pre className="cc-notice__reason mono-sm" tabIndex={0} role="region" aria-label="Reason; use arrow keys to scroll">{reason}</pre>
        ) : null}
        {logPath ? (
          <div className="cc-notice__log">
            <span className="caption">Details in</span>
            <span className="cc-notice__path mono-sm">{logPath}</span>
            {onCopyPath ? <Button size="sm" variant="ghost" icon="copy" onClick={onCopyPath}>Copy path</Button> : null}
          </div>
        ) : null}
        {actions ? <div ref={actionsRef} className="cc-notice__actions">{actions}</div> : null}
      </div>
    </main>
  )
}
