import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { Icon } from '../../ds/atoms/Icon'
import { Segmented } from '../../ds/molecules/Segmented'
import type { SegmentedProps } from '../../ds/molecules/Segmented'
import type { SettingsSection } from './useSettingsSave.ts'

/** The "Saved" caption by a section's heading: always in the page so a screen reader hears it appear, politely. */
export function SavedCaption({ section, saved }: { section: SettingsSection; saved: SettingsSection | undefined }) {
  return (
    <span role="status" className="caption inline-flex items-center gap-1 text-muted">
      {saved === section && (
        <>
          <Icon name="check" size={12} />
          Saved
        </>
      )}
    </span>
  )
}

/** A card of the page: a `section` with its `h2` and, when it saves, the Saved caption. */
export function SettingsCard({ id, title, children, section, saved }: { id: string; title: string; children: ReactNode; section?: SettingsSection; saved?: SettingsSection }) {
  return (
    <section id={id} tabIndex={-1} className="cc-card cc-panel scroll-mt-4" aria-labelledby={`${id}-heading`}>
      <div className="cc-panel__head">
        <h2 id={`${id}-heading`} className="cc-panel__title heading">{title}</h2>
        {section && <SavedCaption section={section} saved={saved} />}
      </div>
      {children}
    </section>
  )
}

/**
 * A Segmented with its visible label and its caption linked by `aria-describedby`. The design-system component has no such
 * prop, so the link is put on its radiogroup here. `reason` is the title while saving is off (T04.03).
 */
export function SegmentedSetting({ id, label, caption, reason, ...rest }: Omit<SegmentedProps, 'label' | 'className'> & { id: string; label: string; caption: string; reason?: string }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    box.current?.querySelector('[role="radiogroup"]')?.setAttribute('aria-describedby', `${id}-caption`)
  }, [id])
  return (
    <div className="cc-settings__field flex flex-col gap-1.5">
      <span className="small">{label}</span>
      <div ref={box} title={reason}>
        <Segmented {...rest} label={label} />
      </div>
      <p id={`${id}-caption`} className="caption text-muted">{caption}</p>
    </div>
  )
}
