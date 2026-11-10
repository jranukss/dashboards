import type { MachineReport } from '../../../shared/machine.ts'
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

const OPEN_IN = [
  { value: 'desktop', label: 'Claude desktop app' },
  { value: 'terminal', label: 'A terminal' },
]
const TERMINALS = [
  { value: 'wt', label: 'Windows Terminal' },
  { value: 'cmd', label: 'Command Prompt' },
]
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

/** The Terminal choice as the machine report has it: with `CC_TERMINAL` set, the variable decides, not the saved setting. */
function terminalValue(settings: Settings, row: MachineReport['rows'][number] | undefined) {
  if (!row?.setBy) return settings.terminal
  return /wt\.exe$/i.test(row.path) ? 'wt' : 'cmd'
}

/** Opening things (R-OS-31). */
export function OpeningCard({ settings, saved, save, report }: CardProps & { report: MachineReport | undefined }) {
  const canSave = useCanSave()
  const reason = canSave ? undefined : CANNOT_SAVE_REASON
  const row = report?.rows.find((r) => r.id === 'terminal')
  const fixed = row?.setBy
  return (
    <SettingsCard id="opening" title="Opening things" section="opening" saved={saved}>
      <SegmentedSetting
        id="open-in"
        label="Open in Claude uses"
        caption="For background runs and general conversations. Conversations started in the Claude desktop app always open there."
        options={OPEN_IN}
        value={settings.openIn}
        disabled={!canSave}
        reason={reason}
        onChange={(v) => save('opening', 'openIn', v as Settings['openIn'])}
      />
      <Field label="Terminal" htmlFor="terminal-field" hint={fixed ? `Set by ${fixed}` : undefined}>
        <Select
          id="terminal-field"
          options={TERMINALS}
          value={terminalValue(settings, row)}
          disabled={!canSave || !!fixed}
          title={fixed ? undefined : reason}
          onChange={(e) => save('opening', 'terminal', e.target.value as Settings['terminal'])}
        />
      </Field>
    </SettingsCard>
  )
}

/** Claude: what background runs may do, with the projects that allow commands, the hooks and the notifications. */
export function ClaudeCard({ projects }: { projects: readonly Project[] }) {
  const allowing = projects.filter((p) => p.allowCommands)
  return (
    <SettingsCard id="claude" title="Claude">
      <div className="flex flex-col gap-1.5">
        <span className="small">Background runs</span>
        <p className="small"><b>Accept edits</b></p>
        <p className="caption text-muted">Claude can edit files; anything else that needs approval is refused. Allow commands is turned on per project, on its Context tab.</p>
        {allowing.length ? (
          <ul className="small m-0 flex list-none flex-col gap-1 p-0">
            {allowing.map((p) => (
              <li key={p.id}>
                <a href={`/projects/${p.id}/context`}>{p.name}</a> allows commands
              </li>
            ))}
          </ul>
        ) : (
          <p className="caption text-muted">No project allows commands.</p>
        )}
      </div>
      <HooksRow />
      <NotificationsRow />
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
