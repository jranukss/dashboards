import { useEffect, useRef, useState } from 'react'
import type { Settings } from '../../../shared/model.ts'
import { send } from '../../data/commands.ts'
import { toast } from '../toasts/useToast.ts'

export type SettingsSection = 'claude' | 'model' | 'appearance'

/** How long the "Saved" caption stays by the section heading. */
export const SAVED_MS = 2000

/**
 * Save on change (product/screens/settings.md): one control's new value goes out as a `settings.patch` that expects the
 * value it replaces. `saved` names the section whose "Saved" caption shows; a refusal is a warning toast, and a
 * conflict or an unreachable server is already said by the toast system.
 */
export function useSettingsSave(settings: Settings | undefined) {
  const [saved, setSaved] = useState<SettingsSection>()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  async function save<K extends keyof Settings>(section: SettingsSection, field: K, value: Settings[K]) {
    if (!settings || settings[field] === value) return
    const reply = await send({
      type: 'settings.patch',
      payload: { set: { [field]: value } as Partial<Settings> },
      // A field that was never saved has no value to send: `null` stands for it (JSON drops `undefined`), and the server reads both the same.
      expect: { [field]: settings[field] ?? null } as Partial<Settings>,
    })
    if (reply.kind === 'refused') toast({ tone: 'warning', text: reply.error })
    if (reply.kind !== 'ok') return
    setSaved(section)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setSaved(undefined), SAVED_MS)
  }

  return { saved, save }
}
