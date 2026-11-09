import { useEffect, useState } from 'react'
import { Button } from '../../ds/atoms/Button'
import { permission, requestPermission, watchPermission } from '../notifications.ts'

const BLOCKED = "Blocked in the browser's site settings. Allow notifications for this site there, then come back."
const UNSUPPORTED = "This browser can't show notifications."
const CAPTION = 'Shown while Command Center is open in a browser tab.'

/**
 * The Windows notifications row (R-CL-25, TR-002): the browser's permission, read again when the window gets focus. The
 * prompt appears only from Turn on notifications; Blocked has no button, only the fix.
 */
export function NotificationsRow() {
  const [state, setState] = useState(permission)
  useEffect(() => watchPermission(setState), [])
  const word = state === 'granted' ? 'On' : state === 'default' ? 'Off' : 'Blocked'
  return (
    <div className="flex flex-col gap-1.5">
      <span className="small">Windows notifications</span>
      <div className="flex flex-wrap items-center gap-3">
        <b className="small">{word}</b>
        {state === 'default' && (
          <Button variant="secondary" aria-describedby="notifications-caption" onClick={() => void requestPermission().then(setState)}>
            Turn on notifications
          </Button>
        )}
      </div>
      {state === 'denied' && <p className="caption text-ink-2">{BLOCKED}</p>}
      {state === 'unsupported' && <p className="caption text-ink-2">{UNSUPPORTED}</p>}
      <p id="notifications-caption" className="caption text-muted">{CAPTION}</p>
    </div>
  )
}
