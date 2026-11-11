import { useId, useState } from 'react'
import type { Project, Task } from '../../../shared/model.ts'
import { PROMPT_LIMIT, taskPrompt } from '../../../shared/prompt.ts'
import { useCanSave } from '../../data/useCanSave.ts'
import { useSaveGate } from '../../data/useSaveGate.ts'
import { Button } from '../../ds/atoms/Button'
import { Icon } from '../../ds/atoms/Icon'
import { TextArea } from '../../ds/atoms/TextArea'
import { Field } from '../../ds/molecules/Field'
import { Segmented } from '../../ds/molecules/Segmented'
import { Dialog } from '../../ds/organisms/Dialog'
import { CUT_NOTE, startClaude, useStartState } from '../claude/startClaude.ts'

export const ACCEPT_EDITS_LINE = 'Accept edits: Claude can edit files; anything else that needs approval is refused.'
export const ALLOW_COMMANDS_LINE = 'Allow commands: Claude can run commands in this folder without asking.'
const WHERE = [
  { value: 'desktop', label: 'Claude desktop app' },
  { value: 'background', label: 'In the background' },
]

/**
 * The More options dialog (product/screens/dialogs.md): start this one task in Claude with an edited prompt, in the desktop app
 * or in the background. No task picker, branch, worktree or pull request (Q-001, Q-002). It closes when the start worked; a
 * failure stays inside it with the reason and the prompt as typed. `onStarting` is told where just before the start, and `undefined`
 * when it failed, so the strip or banner that replaces the opener can take focus when it appears. The cut note is for the desktop link only: a background
 * run reads the whole prompt from stdin.
 */
export function MoreOptionsDialog({ task, project, onStarting, onClose }: { task: Task; project: Project; onStarting?: (where: 'desktop' | 'background' | undefined) => void; onClose: () => void }) {
  const base = useId()
  const promptId = `${base}-prompt`
  const noteId = `${base}-cut`
  const canSave = useCanSave()
  const gate = useSaveGate()
  const starting = useStartState().starting.has(task.id)
  const failure = useStartState().errors.get(task.id)
  const failed = failure?.surface === 'dialog' ? failure.reason : undefined
  const [prompt, setPrompt] = useState(() => taskPrompt(task))
  /** An error left by an earlier start (a card's button) is not this dialog's to show. */
  const [tried, setTried] = useState(false)
  const [where, setWhere] = useState<'desktop' | 'background'>('desktop')
  const background = where === 'background'
  const cut = !background && [...prompt].length > PROMPT_LIMIT

  async function start() {
    setTried(true)
    onStarting?.(where)
    const started = await startClaude(task.id, { mode: where, prompt, surface: 'dialog' })
    if (started) onClose()
    else onStarting?.(undefined)
  }

  return (
    <Dialog
      open
      size="form"
      title={`Start “${task.title}” in Claude`}
      description="Claude reads this folder's CLAUDE.md first."
      error={!tried || failed === undefined ? undefined : `Couldn't start Claude: ${failed}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" icon="play" loading={starting} disabled={canSave && !prompt.trim()} {...gate} onClick={() => void start()}>
            Start in Claude
          </Button>
        </>
      }
    >
      <Field label="Prompt" htmlFor={promptId}>
        <TextArea id={promptId} rows={8} value={prompt} readOnly={starting} aria-describedby={cut ? noteId : undefined} onChange={(e) => setPrompt(e.target.value)} />
      </Field>
      {cut && (
        <p id={noteId} className="caption flex items-start gap-1_5 text-muted">
          <Icon name="alert" size={12} />
          {CUT_NOTE}
        </p>
      )}
      <div className="cc-field">
        <div className="cc-field__label small">
          <span className="font-semibold">Runs in</span>
        </div>
        <Segmented label="Runs in" options={WHERE} value={where} disabled={starting} onChange={(v) => setWhere(v as typeof where)} />
      </div>
      <div className="flex flex-col gap-1">
        <span className="caption text-muted">Folder</span>
        <span className="mono-sm break-all">{project.folder}</span>
      </div>
      {background && <p className="small m-0 text-ink-2">{project.allowCommands ? ALLOW_COMMANDS_LINE : ACCEPT_EDITS_LINE}</p>}
    </Dialog>
  )
}
