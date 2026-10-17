import { useState } from 'react'
import type { AddTaskPreset } from '../state/store'
import { useStore } from '../state/store'
import type { Priority } from '../state/types'
import { Button, Field, Modal, inputClass, textareaClass } from '../components/ui'

export function AddTaskDialog({ preset = {} }: { preset?: AddTaskPreset }) {
  const s = useStore()
  const close = () => s.setDialog(null)
  const [title, setTitle] = useState(preset.title ?? '')
  // '' means no project: a general task.
  const [projectId, setProjectId] = useState<string>(
    preset.general ? '' : (preset.projectId ?? (s.view.name === 'project' ? s.view.projectId : s.view.name === 'general' ? '' : (s.activeProjects[0]?.id ?? ''))),
  )
  const general = !projectId
  const [due, setDue] = useState(preset.due ?? '')
  const [priority, setPriority] = useState<Priority | ''>(preset.priority ?? '')
  const [description, setDescription] = useState(preset.description ?? '')
  const [startNow, setStartNow] = useState(preset.startNow ?? false)
  const [error, setError] = useState('')
  const project = s.projects.find((p) => p.id === projectId)

  const create = () => {
    if (!title.trim()) {
      setError('Give the task a title.')
      return
    }
    const fields = { title: title.trim(), description: description.trim(), projectId: projectId || undefined }
    const id = s.addTask({ ...fields, status: 'pending', owner: 'you', due: due || undefined, priority: priority || undefined })
    if (general) {
      close()
      s.toast('General task added', 'ok', s.view.name === 'general' ? undefined : { label: 'View', run: () => s.setView({ name: 'general' }) })
    } else if (startNow) {
      close()
      s.startInClaude(id, fields)
    } else {
      close()
      s.toast(`Task added to ${project?.name ?? 'project'} · Pending`, 'ok', s.view.name === 'project' && s.view.projectId === projectId ? undefined : { label: 'View', run: () => s.setView({ name: 'project', projectId }) })
    }
  }

  return (
    <Modal
      title="Add task"
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" onClick={create}>
            {!general && startNow ? 'Create and start in Claude' : 'Create task'}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          create()
        }}
      >
        <Field label="Title" htmlFor="t-title">
          <input
            id="t-title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value)
              setError('')
            }}
            placeholder="What needs to happen?"
            aria-invalid={!!error}
            aria-describedby={error ? 't-title-err' : undefined}
            className={inputClass + ' text-[15px]'}
          />
          {error && (
            <span id="t-title-err" className="text-[13px] text-danger">
              {error}
            </span>
          )}
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Project" htmlFor="t-project">
            <select id="t-project" value={projectId} onChange={(e) => setProjectId(e.target.value)} className={inputClass}>
              <option value="">No project</option>
              {s.activeProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Due" htmlFor="t-due" hint="optional">
            <input id="t-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Priority" htmlFor="t-priority">
            <select id="t-priority" value={priority} onChange={(e) => setPriority(e.target.value as Priority | '')} className={inputClass}>
              <option value="">None</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </Field>
        </div>
        <Field label="Details" htmlFor="t-desc" hint={!general && startNow ? 'Claude gets the title and these details' : undefined}>
          <textarea id="t-desc" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Anything that helps whoever picks this up" className={textareaClass} />
        </Field>
        {general ? (
          <p className="m-0 rounded-lg bg-app px-3 py-2.5 text-[13px] leading-snug text-ink-2">
            A general task, not part of any project. It goes to <b>General tasks</b>. You can talk it through with Claude from the task, and the conversation is saved.
          </p>
        ) : (
          <label className="flex min-h-11 items-start gap-2.5 text-sm">
            <input id="t-start" type="checkbox" checked={startNow} onChange={(e) => setStartNow(e.target.checked)} className="mt-0.5 size-[18px] accent-accent" />
            <span className="flex flex-col gap-0.5">
              <span>Start a Claude conversation for this task</span>
              <span className="text-[13px] text-muted">
                {project?.folder ? (
                  <>Opens Claude desktop in <span className="font-mono text-[12px]">{project.folder.split(/[\\/]/).slice(-2).join('/')}</span> with the task. The card follows the conversation.</>
                ) : (
                  'This project has no folder yet, so Claude can’t start here.'
                )}
              </span>
            </span>
          </label>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}
