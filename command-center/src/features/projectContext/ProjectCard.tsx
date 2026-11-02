import { useId, useState } from 'react'
import { PROJECT_NAME_MAX } from '../../../shared/projects.ts'
import type { Project, ProjectColor } from '../../../shared/model.ts'
import type { ProjectFields } from '../../../shared/commands.ts'
import { send } from '../../data/commands.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { ColorDot } from '../../ds/atoms/ColorDot'
import { Icon } from '../../ds/atoms/Icon'
import { TextInput } from '../../ds/atoms/TextInput'
import { Field } from '../../ds/molecules/Field'
import { Segmented } from '../../ds/molecules/Segmented'
import { SwatchGroup } from '../../ds/molecules/SwatchGroup'

const BACKGROUND_OPTIONS = [
  { value: 'default', label: 'Use the default (Accept edits)' },
  { value: 'allow', label: 'Allow commands (auto)' },
]

type Control = 'name' | 'color' | 'background'

/** A refusal under the control that was refused. */
function ErrorLine({ children }: { children: string | undefined }) {
  if (!children) return null
  return (
    <p className="cc-field__error small" role="alert">
      <Icon name="alert" size={14} />
      {children}
    </p>
  )
}

/** The Project card of an archived project: the same facts as a definition list, nothing to change. */
function ProjectFacts({ project }: { project: Project }) {
  const heading = useId()
  return (
    <section className="cc-card cc-panel" aria-labelledby={heading}>
      <div className="cc-panel__head">
        <h2 id={heading} className="cc-panel__title heading">Project</h2>
      </div>
      <dl className="small m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        <dt className="text-muted">Name</dt>
        <dd className="m-0 break-words">{project.name}</dd>
        <dt className="text-muted">Color</dt>
        <dd className="m-0 inline-flex items-center gap-2">
          <ColorDot color={project.color} faded />
          <span className="capitalize">{project.color}</span>
        </dd>
        <dt className="text-muted">Background runs</dt>
        <dd className="m-0">{project.allowCommands ? 'Allow commands (auto)' : 'Use the default (Accept edits)'}</dd>
      </dl>
    </section>
  )
}

/**
 * The Project card of the Context tab: Name (saved when the field is left, Esc or an empty name puts the old one back,
 * Q-013), the colour (saved on pick) and the permission mode for background runs (Q-040, Q-041, Q-045). Every change is
 * one `project.patch` that expects the field it replaces; the cache shows it at once and takes the server's answer.
 */
export function ProjectCard({ project, readOnly }: { project: Project; readOnly?: boolean }) {
  const base = useId()
  const canSave = useCanSave()
  const reason = canSave ? undefined : CANNOT_SAVE_REASON
  const nameId = `${base}-name`
  // What Juan is typing; undefined while the field shows the project's saved name.
  const [draft, setDraft] = useState<string>()
  // Where each control's last refusal shows: under that control.
  const [errors, setErrors] = useState<Partial<Record<Control, string>>>({})
  const allow = project.allowCommands === true
  if (readOnly) return <ProjectFacts project={project} />

  async function patch(control: Control, set: Partial<ProjectFields>, expect: Partial<ProjectFields>) {
    setErrors((current) => ({ ...current, [control]: undefined }))
    const reply = await send({ type: 'project.patch', payload: { id: project.id, set }, expect })
    const error = reply.kind === 'refused' ? reply.error : reply.kind === 'unreachable' ? CANNOT_SAVE_REASON : undefined
    if (error) setErrors((current) => ({ ...current, [control]: error }))
  }

  function saveName() {
    const next = (draft ?? project.name).trim()
    setDraft(undefined)
    if (next && next !== project.name) void patch('name', { name: next }, { name: project.name })
  }

  return (
    <section className="cc-card cc-panel" aria-labelledby={`${base}-heading`}>
      <div className="cc-panel__head">
        <h2 id={`${base}-heading`} className="cc-panel__title heading">Project</h2>
      </div>
      <p className="caption text-muted">Changes save when you leave a field</p>
      <Field label="Name" htmlFor={nameId} error={errors.name}>
        <TextInput
          id={nameId}
          value={draft ?? project.name}
          maxLength={PROJECT_NAME_MAX}
          disabled={!canSave}
          title={reason}
          autoComplete="off"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={saveName}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return
            e.stopPropagation()
            setDraft(undefined)
          }}
        />
      </Field>
      <SwatchGroup value={project.color} disabled={!canSave} disabledTitle={CANNOT_SAVE_REASON} onChange={(color: ProjectColor) => color !== project.color && void patch('color', { color }, { color: project.color })} />
      <ErrorLine>{errors.color}</ErrorLine>
      <div className="flex flex-col gap-1.5">
        <span className="small">Background runs</span>
        <div title={reason}>
          <Segmented
            label="Background runs"
            options={BACKGROUND_OPTIONS}
            value={allow ? 'allow' : 'default'}
            disabled={!canSave}
            onChange={(value) => void patch('background', { allowCommands: value === 'allow' }, { allowCommands: allow })}
          />
        </div>
        <ErrorLine>{errors.background}</ErrorLine>
        <p className="caption text-muted">The permission mode Claude uses when it works on a task in the background. The default lets it edit files and asks before running commands.</p>
        {allow && (
          <p className="small inline-flex items-center gap-1.5 text-ink-2">
            <Icon name="alert" size={14} />
            Claude can run commands in this folder without asking.
          </p>
        )}
      </div>
    </section>
  )
}
