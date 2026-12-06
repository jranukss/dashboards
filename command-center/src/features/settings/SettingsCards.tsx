import type { Project, Settings } from '../../../shared/model.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { Select } from '../../ds/atoms/Select'
import { Field } from '../../ds/molecules/Field'
import { CostLine } from './CostLine.tsx'
import { HooksRow } from './HooksRow.tsx'
import { NotificationsRow } from './NotificationsRow.tsx'
import { SegmentedSetting, SettingsCard } from './SettingsParts.tsx'
import { useCosts } from './useCosts.ts'
import type { SettingsSection } from './useSettingsSave.ts'

export interface CardProps {
  settings: Settings
  saved: SettingsSection | undefined
  save: <K extends keyof Settings>(section: SettingsSection, field: K, value: Settings[K]) => void
}

const MODELS = [
  { value: 'opus', label: 'Opus (most accurate, about 3¢ a message)' },
  { value: 'sonnet', label: 'Sonnet (about 1.5¢ a message)' },
  { value: 'haiku', label: 'Haiku (cheapest; may file notes under the wrong client)' },
]
const THEMES = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

/** C-SET-5: where new sessions start and which projects start in Auto (each name links to its Context tab). */
function PermissionsRow({ projects }: { projects: readonly Project[] }) {
  const auto = projects.filter((p) => p.allowCommands)
  return (
    <div className="flex flex-col gap-1.5">
      <span className="small">Permissions</span>
      <p className="small">
        New sessions start in <b>Accept edits</b>.{' '}
        {auto.length ? (
          <>
            Projects set to Auto:{' '}
            {auto.map((p, i) => (
              <span key={p.id}>
                {i > 0 && ', '}
                <a href={`/projects/${p.id}/context`}>{p.name}</a>
              </span>
            ))}
            .
          </>
        ) : (
          'No project starts in Auto.'
        )}
      </p>
    </div>
  )
}

/** Claude: the permissions new sessions start with, the hooks and the notifications. */
export function ClaudeCard({ projects, settings, saved, save }: CardProps & { projects: readonly Project[] }) {
  return (
    <SettingsCard id="claude" title="Claude" section="claude" saved={saved}>
      <PermissionsRow projects={projects} />
      <HooksRow />
      <NotificationsRow settings={settings} save={(value) => save('claude', 'notifications', value)} />
    </SettingsCard>
  )
}

/** Claude model (R-NB-1, TQ-002 B): one choice for the Assistant, the command bar and the calendar refresh. */
export function ModelCard({ settings, saved, save }: CardProps) {
  const canSave = useCanSave()
  const costs = useCosts()
  return (
    <SettingsCard id="model" title="Claude model" section="model" saved={saved}>
      <p id="model-caption" className="caption text-muted">Used by the Weekly sync Assistant, the command bar and the calendar refresh.</p>
      <Field label="Model" htmlFor="model-field">
        <Select
          id="model-field"
          options={MODELS}
          value={settings.assistantModel}
          aria-describedby={costs ? 'model-caption model-cost' : 'model-caption'}
          disabled={!canSave}
          title={canSave ? undefined : CANNOT_SAVE_REASON}
          onChange={(e) => save('model', 'assistantModel', e.target.value as Settings['assistantModel'])}
        />
      </Field>
      {costs && <CostLine id="model-cost" summary={costs} />}
    </SettingsCard>
  )
}

/** Appearance (Q-017). */
export function AppearanceCard({ settings, saved, save }: CardProps) {
  const canSave = useCanSave()
  return (
    <SettingsCard id="appearance" title="Appearance" section="appearance" saved={saved}>
      <SegmentedSetting
        id="theme"
        label="Theme"
        caption="System follows your Windows setting."
        options={THEMES}
        value={settings.theme}
        disabled={!canSave}
        reason={canSave ? undefined : CANNOT_SAVE_REASON}
        onChange={(v) => save('appearance', 'theme', v as Settings['theme'])}
      />
    </SettingsCard>
  )
}
