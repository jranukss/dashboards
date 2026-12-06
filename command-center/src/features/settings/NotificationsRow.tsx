import { useEffect, useState } from 'react'
import type { Settings } from '../../../shared/model.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { inApp, permission, requestPermission, watchPermission } from '../notifications.ts'
import type { PermissionState } from '../notifications.ts'
import { SegmentedSetting } from './SettingsParts.tsx'

const BLOCKED = "Blocked in the browser's site settings. Allow notifications for this site there, then come back."
const UNSUPPORTED = "This browser can't show notifications."
/** C-SET-7, as revised 2026-11-19 (TR-037). */
const CAPTION = 'Shown while Command Center is running (on a Mac, also with its window closed). After you quit it, nothing is shown; you see what happened when you open it again.'

const OPTIONS = [
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
]

/** Only a refusal is shown; Off with the permission still to ask (`default`) is just Off. */
const refused = (state: PermissionState): PermissionState | undefined => (state === 'denied' || state === 'unsupported' ? state : undefined)

/**
 * The Notifications row (R-CL-25, TR-002, C-SET-7): a plain On / Off switch, Off until Juan turns it on, saved with the
 * settings. In the app main grants the page's permission, so turning it On is just a save. In a browser (the test harness)
 * turning it On asks the browser once; a refusal leaves it Off and says why.
 */
export function NotificationsRow({ settings, save }: { settings: Settings; save: (value: 'on' | 'off') => void }) {
  const canSave = useCanSave()
  const [blocked, setBlocked] = useState<PermissionState | undefined>(() => (inApp() ? undefined : refused(permission())))
  useEffect(() => (inApp() ? undefined : watchPermission((state) => setBlocked(refused(state)))), [])

  async function choose(value: string) {
    if (value === 'off') return save('off')
    if (!inApp()) {
      const state = permission() === 'default' ? await requestPermission() : permission()
      setBlocked(refused(state))
      if (state !== 'granted') return
    }
    save('on')
  }

  return (
    <div className="flex flex-col gap-1.5">
      <SegmentedSetting
        id="notifications"
        label="Notifications"
        caption={CAPTION}
        options={OPTIONS}
        value={settings.notifications === 'on' ? 'on' : 'off'}
        disabled={!canSave}
        reason={canSave ? undefined : CANNOT_SAVE_REASON}
        onChange={(value) => void choose(value)}
      />
      {blocked === 'denied' && <p className="caption text-ink-2">{BLOCKED}</p>}
      {blocked === 'unsupported' && <p className="caption text-ink-2">{UNSUPPORTED}</p>}
    </div>
  )
}
