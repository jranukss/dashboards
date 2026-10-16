import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useStore } from '../state/store'
import type { Owner } from '../state/types'
import { STATUS_LABEL } from '../state/types'
import { parseCommand } from '../lib/parseCommand'
import type { Parsed } from '../lib/parseCommand'
import { Button, Icon, Kbd, Pulse, inputClass } from '../components/ui'
import { formatDue } from '../lib/util'

const EXAMPLES = [
  { name: 'Add task', example: 'add to Client Portal: fix password reset email, due Friday, for Claude', key: 'T' },
  { name: 'Run task with Claude', example: 'run the monday reminder task', key: 'R' },
  { name: 'Move a task', example: 'mark review the mockups as done', key: 'M' },
  { name: 'Weekly sync note', example: 'sync: globex signed the renewal for two more years', key: 'S' },
  { name: 'Talk to Claude', example: 'talk to Claude about helping Steven learn the Agent SDK', key: 'C' },
  { name: 'Go somewhere', example: 'open marketing site', key: 'G' },
]

export function CommandBar({ initial = '' }: { initial?: string }) {
  const s = useStore()
  const close = () => s.setDialog(null)
  const [text, setText] = useState(initial)
  const [settled, setSettled] = useState(initial)
  const [thinking, setThinking] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // Pretend-think: Claude reads the command once you pause typing.
  useEffect(() => {
    if (text === settled) return
    setThinking(true)
    const id = setTimeout(() => {
      setSettled(text)
      setThinking(false)
    }, 550)
    return () => clearTimeout(id)
  }, [text, settled])

  const parsed: Parsed = useMemo(() => parseCommand(settled, { projects: s.activeProjects, tasks: s.activeTasks, meetings: s.meetings, now: s.now }), [settled, s.activeProjects, s.activeTasks, s.meetings]) // eslint-disable-line react-hooks/exhaustive-deps

  // Fields the user can correct before confirming an Add task.
  const [projectOverride, setProjectOverride] = useState<string | undefined>()
  const [ownerOverride, setOwnerOverride] = useState<Owner | undefined>()
  useEffect(() => {
    setProjectOverride(undefined)
    setOwnerOverride(undefined)
  }, [settled])

  const project = (id?: string) => s.projects.find((p) => p.id === id)
  const task = (id?: string) => s.tasks.find((t) => t.id === id)

  let primary: { label: string; run: () => void } | null = null
  let secondary: { label: string; run: () => void }[] = []
  let preview: ReactNode = null

  if (settled.trim() && !thinking) {
    switch (parsed.kind) {
      case 'addTask': {
        // No project named (and not on a project page) makes it a general task. '' in the picker means the same.
        const pid = (projectOverride ?? parsed.projectId ?? (s.view.name === 'project' ? s.view.projectId : undefined)) || undefined
        const general = !pid
        const owner: Owner = general ? 'you' : (ownerOverride ?? parsed.owner)
        const ok = !!parsed.title
        const create = (run: boolean) => {
          if (!ok) return
          const id = s.addTask({ projectId: pid, title: parsed.title, description: '', status: 'pending', owner: run ? 'claude' : owner, due: parsed.due, priority: parsed.priority }, 'Created from the command bar')
          if (run) s.setDialog({ type: 'run', taskId: id })
          else {
            close()
            if (general) s.toast('General task added', 'ok', { label: 'View', run: () => s.setView({ name: 'general' }) })
            else s.toast(`Task added to ${project(pid)?.name} · Pending`, 'ok', { label: 'View', run: () => s.setView({ name: 'project', projectId: pid! }) })
          }
        }
        const canRun = ok && !general
        primary = ok ? { label: parsed.run && canRun ? 'Create and run with Claude' : 'Create task', run: () => create(parsed.run && canRun) } : null
        secondary = [
          ...(canRun && !parsed.run ? [{ label: 'Create and run with Claude', run: () => create(true) }] : []),
          { label: 'Edit in form', run: () => s.setDialog({ type: 'addTask', preset: { title: parsed.title, projectId: pid, general, due: parsed.due, owner, priority: parsed.priority } }) },
        ]
        preview = (
          <>
            <Head chip="Add task" title={parsed.title || 'No title found. Put it after a colon.'} />
            <div className="grid grid-cols-2 gap-3 text-[13px] sm:grid-cols-4">
              <div className="flex flex-col gap-0.5">
                <label htmlFor="cb-project" className="text-muted">Project</label>
                <select id="cb-project" value={pid ?? ''} onChange={(e) => setProjectOverride(e.target.value)} className={inputClass + ' min-h-8 px-2 text-[13px]'}>
                  <option value="">No project (general)</option>
                  {s.activeProjects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <Fact label="Due" value={parsed.due ? formatDue(parsed.due).replace('due ', '') : 'No date'} />
              {general ? (
                <Fact label="Owner" value="You" />
              ) : (
                <div className="flex flex-col gap-0.5">
                  <label htmlFor="cb-owner" className="text-muted">Owner</label>
                  <select id="cb-owner" value={owner} onChange={(e) => setOwnerOverride(e.target.value as Owner)} className={inputClass + ' min-h-8 px-2 text-[13px]'}>
                    <option value="you">You</option>
                    <option value="claude">Claude</option>
                  </select>
                </div>
              )}
              <Fact label="Priority" value={parsed.priority ? parsed.priority[0].toUpperCase() + parsed.priority.slice(1) : 'None'} />
            </div>
          </>
        )
        break
      }
      case 'run': {
        const t = task(parsed.taskId)
        primary = t ? { label: 'Set up Claude', run: () => s.setDialog({ type: 'run', taskId: t.id }) } : null
        secondary = [{ label: 'Choose a task', run: () => s.setDialog({ type: 'run' }) }]
        preview = <Head chip="Run with Claude" title={t ? t.title : `No pending task matches “${parsed.query}”.`} sub={t ? `${project(t.projectId)?.name} · ${t.owner === 'claude' ? 'for Claude' : 'yours now, Claude takes it over'}` : undefined} />
        break
      }
      case 'move': {
        const t = task(parsed.taskId)
        primary = t ? { label: `Move to ${STATUS_LABEL[parsed.status]}`, run: () => { s.moveTask(t.id, parsed.status); close(); s.toast(`“${t.title}” moved to ${STATUS_LABEL[parsed.status]}`) } } : null
        preview = <Head chip="Move task" title={t ? t.title : `No task matches “${parsed.query}”.`} sub={t ? `${STATUS_LABEL[t.status]} → ${STATUS_LABEL[parsed.status]}` : undefined} />
        break
      }
      case 'open': {
        const target = parsed.target
        const label = target.name === 'project' ? project(target.projectId)?.name : target.name === 'sync' ? (s.notebooks[0]?.name ?? 'Weekly sync notes') : target.name === 'due' ? 'Due dates' : target.name === 'general' ? 'General tasks' : 'Home'
        primary = { label: `Go to ${label}`, run: () => { s.setView(target.name === 'sync' ? { name: 'notebook', notebookId: s.notebooks[0]?.id ?? '' } : target); close() } }
        preview = <Head chip="Go to" title={label ?? ''} />
        break
      }
      case 'sync': {
        const nb = s.notebooks[0]
        primary = nb
          ? {
              label: 'Send to the assistant',
              run: () => {
                s.notebookSend(nb.id, parsed.text)
                close()
                s.setView({ name: 'notebook', notebookId: nb.id })
              },
            }
          : null
        preview = <Head chip={nb?.name ?? 'Weekly sync notes'} title={parsed.text} sub="The assistant files it under the right client, or asks you which one." />
        break
      }
      case 'chat': {
        const title = parsed.title
        primary = title
          ? {
              label: 'Start conversation',
              run: () => {
                const id = s.addTask({ title, description: '', status: 'pending', owner: 'you' }, 'Created from the command bar')
                s.sendChat(id, title)
                close()
                s.openTask(id)
              },
            }
          : null
        preview = <Head chip="Talk to Claude" title={title || 'What about? Write it after “about”.'} sub={title ? 'Creates a general task with a saved conversation. Claude answers right away.' : undefined} />
        break
      }
      default:
        preview = (
          <p className="m-0 text-sm text-ink-2">
            I could not tell what to do with that. Start with <b>add</b>, <b>note</b>, <b>run</b>, <b>mark</b>, <b>talk to Claude</b> or <b>open</b>, or pick an example below.
          </p>
        )
    }
  }

  const run = primary
  return (
    <div data-layer="modal" className="fixed inset-0 z-40 flex items-start justify-center bg-ink/40 p-4 pt-[10vh]" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-modal="true" aria-label="Command bar" className="cc-in w-full max-w-[760px] overflow-hidden rounded-2xl bg-surface shadow-[0_24px_60px_rgba(21,23,28,0.35)]">
        <form
          className="flex items-center gap-3 border-b border-line px-5 py-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (text !== settled) {
              setSettled(text)
              setThinking(false)
              return
            }
            run?.run()
          }}
        >
          <Icon name="spark" size={20} className="text-accent" />
          <label htmlFor="cmd" className="sr-only">Command</label>
          <input
            id="cmd"
            ref={inputRef}
            autoFocus
            autoComplete="off"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && close()}
            placeholder="Tell Claude what to do…"
            className="min-w-0 flex-1 border-0 bg-transparent text-[17px] text-ink outline-none placeholder:text-muted focus-visible:outline-none"
          />
          <Kbd>Esc</Kbd>
        </form>

        {(thinking || (settled.trim() && preview)) && (
          <div className="flex flex-col gap-3 border-b border-line bg-[#F8F9FB] px-5 py-4" aria-live="polite">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-muted uppercase">
              {thinking ? <><Pulse /> Claude is reading…</> : 'Claude understood'}
            </div>
            {!thinking && (
              <>
                <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3.5">{preview}</div>
                <div className="flex flex-wrap gap-2">
                  {run && (
                    <Button variant="primary" onClick={run.run}>
                      {run.label} <span className="font-mono font-normal opacity-85">↵</span>
                    </Button>
                  )}
                  {secondary.map((b) => (
                    <Button key={b.label} onClick={b.run}>{b.label}</Button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        <div className="flex flex-col px-2.5 pt-3 pb-3.5">
          <div className="px-2 pb-2 text-xs font-semibold tracking-wider text-muted uppercase">Quick commands</div>
          {EXAMPLES.map((c) => (
            <button
              key={c.name}
              type="button"
              onClick={() => {
                setText(c.example)
                inputRef.current?.focus()
              }}
              className="flex min-h-11 items-center gap-3 rounded-lg px-2 text-left hover:bg-app cursor-pointer"
            >
              <span className="w-[170px] flex-none text-sm font-semibold">{c.name}</span>
              <span className="min-w-0 flex-1 truncate text-[13px] text-muted">“{c.example}”</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function Head({ chip, title, sub }: { chip: string; title: string; sub?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-md bg-progress-soft px-2 py-0.5 text-xs font-semibold text-progress-ink">{chip}</span>
        <span className="text-base font-semibold">{title}</span>
      </div>
      {sub && <span className="text-[13px] text-muted">{sub}</span>}
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-muted">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  )
}
