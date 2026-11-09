import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { MAX_TEXT_CHARS } from '../../../shared/commandBar.ts'
import type { ParseResult } from '../../../shared/commandBar.ts'
import { TITLE_MAX } from '../../../shared/commands.ts'
import type { Task } from '../../../shared/model.ts'
import { STATUS_LABEL } from '../../../shared/status.ts'
import { CLAUDE_UNREACHABLE, parseCommandText } from '../../data/api.ts'
import { cache, useProjects, useTasks } from '../../data/cache.ts'
import { CANNOT_SAVE_REASON, useCanSave } from '../../data/useCanSave.ts'
import { Button } from '../../ds/atoms/Button'
import { ColorDot } from '../../ds/atoms/ColorDot'
import { Icon } from '../../ds/atoms/Icon'
import { Kbd } from '../../ds/atoms/Kbd'
import { LiveDot } from '../../ds/atoms/LiveDot'
import { Tag } from '../../ds/atoms/Tag'
import { Dialog } from '../../ds/organisms/Dialog'
import { useOpenTask } from '../drawer/useOpenTask.ts'
import { candidates, chosenTask, examples, NOT_UNDERSTOOD, previewOf, toAction } from './commandBarView.ts'
import type { Lookup, Preview } from './commandBarView.ts'
import { perform, unarchive } from './perform.ts'
import type { Outcome } from './perform.ts'

export const INPUT_ID = 'cc-command-input'
export const COMMAND_BAR_LABEL = 'Command bar'
/** Q-019: no answer in 20 s means "Couldn't reach Claude." The server gives up at the same time. */
export const CLAUDE_WAIT_MS = 20_000

const lookup: Lookup = { project: (id) => cache.project(id), task: (id) => cache.task(id) }

/** Nothing asked yet, Claude is reading, or Claude answered (`result` is for the text as it was when asked). */
type Stage = { kind: 'idle' } | { kind: 'reading' } | { kind: 'answered'; result: ParseResult }

/**
 * The command bar (flows/command-bar.md, dialogs.md): plain English in, one proposed action out, and nothing happens until
 * Enter or the button. Claude only reads the sentence; the app performs the action. `onEditInForm` replaces the bar with Add task.
 */
export function CommandBar({ projectId, onClose, onEditInForm }: { projectId?: string; onClose: () => void; onEditInForm: (title: string) => void }) {
  const canSave = useCanSave()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const openTask = useOpenTask()
  const { active } = useProjects()
  const tasks = useTasks()
  const base = useId()
  const [text, setText] = useState('')
  const [stage, setStage] = useState<Stage>({ kind: 'idle' })
  /** The task Juan chose from "Which task?". */
  const [picked, setPicked] = useState<string>()
  const [highlight, setHighlight] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  /** The request in flight; typing or closing drops it. */
  const asking = useRef<AbortController>(undefined)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => () => asking.current?.abort(), [])

  const result = stage.kind === 'answered' ? stage.result : undefined
  const proposal = result?.result === 'proposal' ? result.proposal : undefined
  const named = proposal ? candidates(proposal, lookup) : []
  const needsPick = (proposal?.action === 'start_in_claude' || proposal?.action === 'move') && named.length > 1 && picked === undefined
  const task = proposal && !needsPick ? chosenTask(proposal, lookup, picked) : undefined
  const preview = proposal && !needsPick ? previewOf(proposal, lookup, task) : undefined
  // A proposal about something that is gone by now says nothing useful: treat it as not understood.
  const understood = proposal && (needsPick || preview) ? proposal : undefined
  const sample = useMemo(() => examples(active, tasks), [active, tasks])
  const optionId = (i: number) => `${base}-task-${i}`

  function edit(next: string) {
    asking.current?.abort()
    asking.current = undefined
    setText(next)
    setStage({ kind: 'idle' })
    setPicked(undefined)
    setHighlight(0)
    setError(undefined)
  }

  async function read() {
    const sentence = text.trim()
    if (!sentence) return
    asking.current?.abort()
    const mine = new AbortController()
    asking.current = mine
    const timer = setTimeout(() => mine.abort(), CLAUDE_WAIT_MS)
    setError(undefined)
    setPicked(undefined)
    setHighlight(0)
    setStage({ kind: 'reading' })
    const answer = await parseCommandText(sentence, projectId, mine.signal)
    clearTimeout(timer)
    // Typed again, or closed, while Claude was reading: this answer is for an older sentence.
    if (asking.current !== mine) return
    asking.current = undefined
    setStage({ kind: 'answered', result: answer })
  }

  async function run(action: () => Promise<Outcome>) {
    if (busy) return
    setBusy(true)
    setError(undefined)
    const outcome = await action()
    if (outcome.ok) return onClose()
    setBusy(false)
    setError(outcome.error)
  }

  const choose = (index: number) => {
    const id = named[index]?.id
    if (id) setPicked(id)
  }

  function act() {
    if (!canSave || !understood || !preview) return
    void run(() => perform(understood, task, { navigate, pathname, openTask }))
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (needsPick && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      setHighlight((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + named.length) % named.length)
      return
    }
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    e.preventDefault()
    if (stage.kind === 'reading' || busy) return
    if (needsPick) return choose(highlight)
    if (understood) return act()
    void read()
  }

  const editInForm = () => onEditInForm(text.trim().slice(0, TITLE_MAX))
  const savingProps = { disabled: !canSave, title: canSave ? undefined : CANNOT_SAVE_REASON }

  const renderFooter = () => {
    if (needsPick) {
      return (
        <>
          <Hint label="Choose task" />
          <Button variant="primary" onClick={() => choose(highlight)}>
            Choose task
          </Button>
        </>
      )
    }
    if (!understood || !preview) return undefined
    return (
      <>
        <Hint label={preview.primary} />
        <Button variant="primary" icon={preview.icon} loading={busy} onClick={act} {...savingProps}>
          {preview.primary}
        </Button>
      </>
    )
  }

  const renderBody = () => {
    if (stage.kind === 'reading') {
      return (
        <p role="status" className="small flex items-center gap-2 text-ink-2">
          <LiveDot />
          Reading…
        </p>
      )
    }
    if (!result) {
      return (
        <div className="flex flex-col gap-2">
          <span className="overline caption text-muted">Try</span>
          <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label="Examples">
            {sample.map((example) => (
              <li key={example}>
                <button
                  type="button"
                  className="cc-focus small w-full rounded-md border-0 bg-transparent px-2 py-1_5 text-left text-ink-2 hover:bg-surface-2"
                  onClick={() => {
                    edit(example)
                    input.current?.focus()
                  }}
                >
                  {example}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )
    }
    if (needsPick) {
      return (
        <div className="flex flex-col gap-2">
          <span id={`${base}-which`} className="overline caption text-muted">
            Which task?
          </span>
          <ul id={`${base}-tasks`} role="listbox" aria-labelledby={`${base}-which`} className="m-0 flex list-none flex-col gap-1 p-0">
            {named.map((t, i) => (
              <li
                key={t.id}
                id={optionId(i)}
                role="option"
                aria-selected={i === highlight}
                className={`small flex cursor-pointer flex-col gap-0_5 rounded-md px-3 py-2 ${i === highlight ? 'bg-accent-soft text-accent-ink' : 'text-ink hover:bg-surface-2'}`}
                // The input keeps focus, so typing goes on working.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(i)}
              >
                <span className="font-semibold">{t.title}</span>
                <TaskLine task={t} />
              </li>
            ))}
          </ul>
        </div>
      )
    }
    if (understood && preview) return <Understood preview={preview} />
    if (result.result === 'archived') {
      return (
        <div role="status" className="flex flex-wrap items-center gap-3">
          <p className="small m-0 flex-1 text-ink">{result.projectName} is archived.</p>
          <Button icon="undo" loading={busy} onClick={() => void run(() => unarchive(result.projectId, navigate))} {...savingProps}>
            Unarchive
          </Button>
        </div>
      )
    }
    if (result.result === 'unreachable') return <Failure text={CLAUDE_UNREACHABLE} onEdit={editInForm} />
    return <Failure text={`${NOT_UNDERSTOOD} Try “add a task to ${active[0]?.name ?? 'Dashboards'}: …”.`} onEdit={editInForm} />
  }

  return (
    <Dialog
      open
      bare
      size="command"
      title={COMMAND_BAR_LABEL}
      error={error}
      onClose={onClose}
      footer={renderFooter()}
    >
      <div className="flex items-center gap-3 border-b border-line pb-4">
        <span className="inline-flex text-accent" aria-hidden="true">
          <Icon name="spark" size={18} />
        </span>
        <label htmlFor={INPUT_ID} className="cc-sr">
          Tell Claude what to do
        </label>
        <input
          ref={input}
          id={INPUT_ID}
          className="cc-focus cc-cmdbar__input"
          value={text}
          placeholder={sample[0]}
          maxLength={MAX_TEXT_CHARS}
          readOnly={busy}
          autoComplete="off"
          spellCheck={false}
          {...(needsPick && { role: 'combobox', 'aria-expanded': true, 'aria-controls': `${base}-tasks`, 'aria-activedescendant': optionId(highlight) })}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <Kbd>Esc</Kbd>
      </div>
      {renderBody()}
    </Dialog>
  )
}

function Hint({ label }: { label: string }) {
  return (
    <span className="caption mr-auto flex items-center gap-1_5 text-muted">
      <Kbd>Enter</Kbd> to {toAction(label)}
    </span>
  )
}

function Failure({ text, onEdit }: { text: string; onEdit: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3">
      <p className="small m-0 flex-1 text-ink">{text}</p>
      <Button icon="pen" onClick={onEdit}>
        Edit in form
      </Button>
    </div>
  )
}

function TaskLine({ task }: { task: Task }) {
  const project = task.projectId ? cache.project(task.projectId) : undefined
  return (
    <span className="caption flex items-center gap-2 text-muted">
      {project ? (
        <>
          <ColorDot color={project.color} size={8} />
          {project.name}
        </>
      ) : (
        'General'
      )}
      <span aria-hidden="true">·</span>
      {STATUS_LABEL[task.status]}
    </span>
  )
}

function Understood({ preview }: { preview: Preview }) {
  return (
    <div className="flex flex-col gap-3" aria-live="polite">
      <span className="overline caption text-muted">Claude understood</span>
      <dl className="small m-0 grid grid-cols-[80px_1fr] items-center gap-x-3 gap-y-2_5">
        <dt className="text-muted">Command</dt>
        <dd className="m-0">
          <Tag tone="accent" icon={preview.icon}>
            {preview.command}
          </Tag>
        </dd>
        {preview.rows.map((row) => (
          <Row key={row.term} row={row} />
        ))}
      </dl>
    </div>
  )
}

function Row({ row }: { row: Preview['rows'][number] }) {
  return (
    <>
      <dt className="text-muted">{row.term}</dt>
      <dd className={`m-0 min-w-0 break-words text-ink ${row.kind === 'strong' ? 'font-semibold' : ''} ${row.kind === 'mono' ? 'cc-mono' : ''} ${row.kind === 'project' ? 'flex items-center gap-2' : ''}`}>
        {row.kind === 'project' && <ColorDot color={row.color} size={8} />}
        {row.text}
      </dd>
    </>
  )
}
