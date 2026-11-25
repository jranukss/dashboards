import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import type { ClaudeSession, Project, Task } from '../../../shared/model.ts'
import { taskPrompt } from '../../../shared/prompt.ts'
import { useCanSave } from '../../data/useCanSave.ts'
import { Button } from '../../ds/atoms/Button'
import { Select } from '../../ds/atoms/Select'
import { TextArea } from '../../ds/atoms/TextArea'
import { Field } from '../../ds/molecules/Field'
import { Segmented } from '../../ds/molecules/Segmented'
import { Dialog } from '../../ds/organisms/Dialog'
import { projectMode, startClaude, useStartState } from '../claude/startClaude.ts'
import { HELPER_UNREACHABLE } from '../session/chatText.ts'
import { ALIASES, DEFAULT_MODEL } from '../session/useSessionControls.ts'

export const EMPTY_PROMPT_REASON = 'Write a prompt to start.'
const TERMINAL_LATER = 'Comes with the terminal view'

type Mode = ClaudeSession['permissionMode']
type Opens = 'chat' | 'terminal' | 'none'

/** C-START-8 to C-START-11: the option's name and the caption shown under the group while it is selected. */
const MODES: { value: Mode; label: string; caption: string }[] = [
  { value: 'default', label: 'Ask', caption: 'Claude asks before it edits a file or runs a command.' },
  { value: 'acceptEdits', label: 'Accept edits', caption: 'Claude edits files in this folder without asking. It asks before anything else.' },
  { value: 'auto', label: 'Auto', caption: 'Claude edits and runs commands without asking, and checks each step for risk first. It asks when a step looks risky.' },
  { value: 'plan', label: 'Plan', caption: 'Claude only reads and plans. It shows you the plan before it changes anything.' },
]
/** C-START-14 to C-START-16. */
const OPENS: { value: Opens; label: string; caption: string; disabled?: boolean; title?: string }[] = [
  { value: 'chat', label: 'Chat', caption: 'Opens the conversation here, in Command Center.' },
  { value: 'terminal', label: 'Terminal', caption: "Opens Claude Code's own screen here, in Command Center.", disabled: true, title: TERMINAL_LATER },
  { value: 'none', label: "Don't open", caption: 'Claude starts without opening anything. The card follows it and moves to Waiting for you when Claude needs you.' },
]

/** A Segmented group with its visible label and the caption of the selected option, which the group points at with `aria-describedby`. */
function Captioned({ label, options, value, disabled, onChange }: { label: string; options: { value: string; label: string; caption: string; disabled?: boolean; title?: string }[]; value: string; disabled: boolean; onChange: (value: string) => void }) {
  const captionId = useId()
  const holder = useRef<HTMLDivElement>(null)
  // Segmented has no prop for it, so the radiogroup it draws is given the link here.
  useEffect(() => {
    holder.current?.querySelector('[role="radiogroup"]')?.setAttribute('aria-describedby', captionId)
  }, [captionId])
  return (
    <div className="cc-field">
      <div className="cc-field__label small">
        <span className="font-semibold">{label}</span>
      </div>
      <div ref={holder}>
        <Segmented label={label} options={options} value={value} disabled={disabled} onChange={onChange} />
      </div>
      <p id={captionId} className="caption text-muted">
        {options.find((o) => o.value === value)?.caption}
      </p>
    </div>
  )
}

/**
 * The More options dialog (product/v2/flows/start-in-claude.md): start this one task in Claude with an edited prompt, a permission mode,
 * a model and where it opens. Every field starts from its default each time it opens. It closes when the start worked; a failure stays
 * inside it with the reason and the prompt as typed. `onStart` is told as Start is pressed: the task can get its session, and take this dialog with it, before the answer comes back. The whole prompt is sent.
 */
export function MoreOptionsDialog({ task, project, onStart, onClose }: { task: Task; project: Project; onStart?: () => void; onClose: () => void }) {
  const base = useId()
  const promptId = `${base}-prompt`
  const modelId = `${base}-model`
  const navigate = useNavigate()
  const canSave = useCanSave()
  const state = useStartState()
  const starting = state.starting.has(task.id)
  const failure = state.errors.get(task.id)
  const failed = failure?.surface === 'dialog' ? failure.reason : undefined
  const [prompt, setPrompt] = useState(() => taskPrompt(task))
  const [mode, setMode] = useState<Mode>(() => projectMode(project))
  const [model, setModel] = useState(DEFAULT_MODEL.value)
  const [opens, setOpens] = useState<Opens>('chat')
  /** An error left by an earlier start (a card's button) is not this dialog's to show. */
  const [tried, setTried] = useState(false)
  const reason = !canSave ? HELPER_UNREACHABLE : !prompt.trim() ? EMPTY_PROMPT_REASON : undefined

  async function start() {
    setTried(true)
    onStart?.()
    const started = await startClaude(task.id, { prompt, permissionMode: mode, ...(model && { model }), opensIn: opens === 'none' ? 'none' : 'chat', surface: 'dialog', navigate })
    if (started) onClose()
  }

  return (
    <Dialog
      open
      size="form"
      title={`Start “${task.title}” in Claude`}
      description="Claude works in this folder and reads its CLAUDE.md first."
      error={!tried || failed === undefined ? undefined : `Couldn't start Claude: ${failed}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" icon="play" loading={starting} disabledReason={reason} onClick={() => void start()}>
            Start in Claude
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <span className="caption text-muted">Folder</span>
        <span className="mono-sm break-all">{project.folder}</span>
      </div>
      <Field label="Prompt" htmlFor={promptId} hint="Claude gets this as your first message.">
        <TextArea id={promptId} rows={8} value={prompt} readOnly={starting} onChange={(e) => setPrompt(e.target.value)} />
      </Field>
      <Captioned label="Permissions" options={MODES} value={mode} disabled={starting} onChange={(v) => setMode(v as Mode)} />
      <Field label="Model" htmlFor={modelId}>
        <Select id={modelId} options={[DEFAULT_MODEL, ...ALIASES].map((m) => ({ value: m.value, label: m.label }))} value={model} disabled={starting} onChange={(e) => setModel(e.target.value)} />
      </Field>
      <Captioned label="Opens in" options={OPENS} value={opens} disabled={starting} onChange={(v) => setOpens(v as Opens)} />
    </Dialog>
  )
}
