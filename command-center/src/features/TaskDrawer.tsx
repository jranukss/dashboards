import { useState } from 'react'
import { useStore } from '../state/store'
import type { Owner, Priority, Status } from '../state/types'
import { STATUS_LABEL, STATUS_ORDER } from '../state/types'
import { Button, Dot, Drawer, Icon, IconButton, Pulse, StatusChip, inputClass, statusChipClass, textareaClass } from '../components/ui'
import { ago, clock, cx, formatDue } from '../lib/util'
import { CodeSection } from './TaskCode'
import { TaskChat } from './TaskChat'

export function TaskDrawer({ taskId }: { taskId: string }) {
  const s = useStore()
  const close = () => s.openTask(null)
  const task = s.tasks.find((t) => t.id === taskId)
  const [reply, setReply] = useState('')
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(task?.title ?? '')
  const [description, setDescription] = useState(task?.description ?? '')
  const [confirmDelete, setConfirmDelete] = useState(false)
  if (!task) return null

  const project = s.projects.find((p) => p.id === task.projectId)
  const session = task.session
  const waiting = task.status === 'waiting' && session?.question
  // General tasks have no project: you own them, and Claude helps through a conversation instead of a run.
  const general = !task.projectId
  const moveTargets = general ? (['pending', 'in_progress', 'done'] as Status[]) : STATUS_ORDER

  const sendReply = () => {
    if (!reply.trim()) return
    s.reply(task.id, reply)
    setReply('')
    s.toast('Reply sent. Claude is working again.', 'info')
  }

  const move = (st: Status) => {
    if (st === 'in_progress' && task.owner === 'claude' && !session) {
      s.setDialog({ type: 'run', taskId: task.id })
      return
    }
    s.moveTask(task.id, st)
    s.toast(`Moved to ${STATUS_LABEL[st]}`)
  }

  const saveEdit = () => {
    s.updateTask(task.id, { title: title.trim() || task.title, description: description.trim() })
    setEditing(false)
  }

  return (
    <Drawer label={`Task: ${task.title}`} onClose={close}>
      <div className="flex items-center gap-2.5 border-b border-line px-5 py-3">
        <StatusChip status={task.status} />
        {general && (
          <button type="button" onClick={() => { s.setView({ name: 'general' }); close() }} className="flex items-center gap-1.5 text-[13px] text-muted hover:text-ink cursor-pointer">
            <Icon name="list" size={13} />
            General task
          </button>
        )}
        {project && (
          <button type="button" onClick={() => { s.setView({ name: 'project', projectId: project.id }); close() }} className="flex items-center gap-1.5 text-[13px] text-muted hover:text-ink cursor-pointer">
            <Dot color={project.color} size={8} />
            {project.name}
          </button>
        )}
        <IconButton label="Close" icon="close" className="ml-auto" onClick={close} />
      </div>

      <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-5">
        {/* title + meta */}
        <div className="flex flex-col gap-2.5">
          {editing ? (
            <>
              <label htmlFor="d-title" className="sr-only">Title</label>
              <input id="d-title" value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass + ' text-lg font-bold'} />
              <label htmlFor="d-desc" className="sr-only">Details</label>
              <textarea id="d-desc" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} className={textareaClass} placeholder="Details" />
              <div className="flex gap-2">
                <Button variant="primary" size="sm" className="min-h-9" onClick={saveEdit}>Save</Button>
                <Button size="sm" className="min-h-9" onClick={() => { setEditing(false); setTitle(task.title); setDescription(task.description) }}>Cancel</Button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start gap-2">
                <h1 className="m-0 flex-1 text-[22px] leading-tight font-bold">{task.title}</h1>
                <IconButton label="Edit title and details" icon="pen" className="-mt-2 -mr-2" onClick={() => setEditing(true)} />
              </div>
              {task.description ? <p className="m-0 text-sm leading-relaxed text-ink-2">{task.description}</p> : <p className="m-0 text-sm text-muted">No details yet.</p>}
            </>
          )}
          <div className="grid grid-cols-3 gap-2">
            {general ? (
              <div className="flex flex-col gap-1">
                <label htmlFor="d-project" className="text-xs text-muted">Project</label>
                <select
                  id="d-project"
                  value=""
                  onChange={(e) => {
                    const p = s.projects.find((x) => x.id === e.target.value)
                    if (!p) return
                    s.updateTask(task.id, { projectId: p.id })
                    s.toast(`Moved to ${p.name}. The conversation stays with the task.`)
                  }}
                  className={inputClass + ' min-h-9 text-[13px]'}
                >
                  <option value="">None</option>
                  {s.activeProjects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                <label htmlFor="d-owner" className="text-xs text-muted">Owner</label>
                <select id="d-owner" value={task.owner} onChange={(e) => s.updateTask(task.id, { owner: e.target.value as Owner })} className={inputClass + ' min-h-9 text-[13px]'}>
                  <option value="you">You</option>
                  <option value="claude">Claude</option>
                </select>
              </div>
            )}
            <div className="flex flex-col gap-1">
              <label htmlFor="d-priority" className="text-xs text-muted">Priority</label>
              <select id="d-priority" value={task.priority ?? ''} onChange={(e) => s.updateTask(task.id, { priority: (e.target.value || undefined) as Priority | undefined })} className={inputClass + ' min-h-9 text-[13px]'}>
                <option value="">None</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="d-due" className="text-xs text-muted">Due {task.due && <span>· {formatDue(task.due).replace('due ', '')}</span>}</label>
              <input id="d-due" type="date" value={task.due ?? ''} onChange={(e) => s.updateTask(task.id, { due: e.target.value || undefined })} className={inputClass + ' min-h-9 text-[13px]'} />
            </div>
          </div>
        </div>

        {/* Claude is asking */}
        {waiting && (
          <section aria-labelledby="ask-h" className="flex flex-col gap-3 rounded-xl border border-wait-line bg-wait-bg p-4">
            <div className="flex items-center gap-2">
              <h2 id="ask-h" className="m-0 text-sm font-bold">Claude is asking</h2>
              <span className="text-xs text-muted">{ago(task.updatedAt, s.now)}</span>
              {session.viewed && <span className="ml-auto text-xs text-muted">Viewed</span>}
            </div>
            <p className="m-0 max-h-72 overflow-y-auto text-sm leading-relaxed whitespace-pre-wrap text-[#2A2D35]">{session.question}</p>
            {session.real && session.mode === 'desktop' ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary" onClick={() => s.openInClaude(task.id)}>Respond in Claude</Button>
                <span className="text-[13px] text-ink-2">Opens this conversation in the desktop app. The card moves on its own once Claude continues.</span>
              </div>
            ) : (
            <>
            <label htmlFor="d-reply" className="text-[13px] font-semibold">Quick reply</label>
            <textarea
              id="d-reply"
              rows={3}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) sendReply()
              }}
              placeholder="Type an answer. It goes to this same session."
              className={textareaClass}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" onClick={sendReply} disabled={!reply.trim()}>Send reply</Button>
              <Button onClick={() => s.openInClaude(task.id)}>Open in Claude</Button>
              {!session.viewed && (
                <Button variant="ghost" onClick={() => s.markViewed(task.id)}>Mark viewed</Button>
              )}
              <span className="text-xs text-muted">Ctrl+Enter sends</span>
            </div>
            </>
            )}
          </section>
        )}

        {(general || task.chat) && <TaskChat task={task} />}

        {/* Run with Claude */}
        {!general && !session && task.status !== 'done' && (
          <section className="flex flex-col gap-2 rounded-xl border border-dashed border-line-2 p-4">
            <span className="text-sm text-ink-2">{task.owner === 'claude' ? 'Claude has not started this task yet.' : 'You own this task. Hand it to Claude if you like.'}</span>
            <Button variant="primary" className="self-start" onClick={() => s.setDialog({ type: 'run', taskId: task.id })}>
              <Icon name="play" size={14} />
              Run with Claude
            </Button>
          </section>
        )}

        <CodeSection task={task} />

        {/* Linked session */}
        {session && (
          <section aria-labelledby="sess-h" className="flex flex-col gap-2.5">
            <div className="flex items-center gap-2">
              <h2 id="sess-h" className="m-0 flex-1 text-sm font-bold">Linked Claude session</h2>
              <Button size="sm" className="min-h-9" onClick={() => s.openInClaude(task.id)}>
                <Icon name="external" size={13} />
                Open in Claude
              </Button>
            </div>
            {task.status === 'in_progress' &&
              (project?.closedAt ? (
                <div className="rounded-lg bg-app px-3 py-2 text-[13px] text-ink-2">Paused while the project is closed. It continues when you reopen the project.</div>
              ) : (
                <div className="flex items-center gap-2 rounded-lg bg-accent-tint px-3 py-2 text-[13px] text-accent-ink">
                  <Pulse />
                  {session.activity} · {ago(session.lastActivityAt, s.now)}
                </div>
              ))}
            {session.lastText && (task.status === 'review' || task.status === 'done') && (
              <div className="flex flex-col gap-1 rounded-lg border border-line bg-surface px-3 py-2.5">
                <span className="text-xs font-semibold text-muted">Claude’s final message</span>
                <p className="m-0 max-h-72 overflow-y-auto text-[13px] leading-relaxed whitespace-pre-wrap">{session.lastText}</p>
              </div>
            )}
            <dl className="m-0 grid grid-cols-[110px_1fr] gap-x-3 gap-y-2 text-[13px]">
              <dt className="text-muted">Session</dt>
              <dd className="m-0 font-mono">{session.id.slice(0, 8)}…{session.id.slice(-4)}</dd>
              <dt className="text-muted">Folder</dt>
              <dd className="m-0 font-mono break-all">{session.worktree ?? project?.folder ?? 'home folder'}</dd>
              <dt className="text-muted">Model</dt>
              <dd className="m-0">{session.model}</dd>
              <dt className="text-muted">Started</dt>
              <dd className="m-0">{clock(session.startedAt)} · {session.mode === 'desktop' ? 'in Claude desktop' : session.mode === 'terminal' ? 'in a terminal' : 'in the background'}</dd>
              <dt className="text-muted">Transcript</dt>
              <dd className="m-0">{session.transcriptKb} KB · {session.turns} turns</dd>
              <dt className="text-muted">Process</dt>
              <dd className="m-0 flex items-center gap-1.5">
                <span aria-hidden="true" className={cx('size-2 rounded-full', task.status === 'in_progress' ? 'bg-accent' : task.status === 'waiting' ? 'bg-wait' : 'bg-[#B9BECA]')} />
                {task.status === 'in_progress' ? 'Alive, working' : task.status === 'waiting' ? 'Alive, at the prompt' : 'Finished'}
              </dd>
            </dl>
          </section>
        )}

        {/* History */}
        <section aria-labelledby="hist-h" className="flex flex-col gap-2.5">
          <h2 id="hist-h" className="m-0 text-sm font-bold">History</h2>
          <ol className="m-0 flex list-none flex-col gap-2.5 p-0 text-[13px]">
            {task.history.slice().reverse().map((h, i) => (
              <li key={i} className="flex items-baseline gap-2.5">
                <span className="w-11 flex-none font-mono text-muted">{clock(h.at)}</span>
                <span className={cx('flex-none rounded-[5px] px-1.5 py-px text-[11px] font-semibold', statusChipClass[h.status])}>{STATUS_LABEL[h.status]}</span>
                <span className="text-ink-2">{h.text}</span>
              </li>
            ))}
          </ol>
        </section>

      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-4">
        <label htmlFor="d-move" className="sr-only">Move to</label>
        <select id="d-move" value="" onChange={(e) => e.target.value && move(e.target.value as Status)} className={inputClass.replace('w-full', 'w-auto')}>
          <option value="">Move to…</option>
          {moveTargets.filter((st) => st !== task.status).map((st) => (
            <option key={st} value={st}>{STATUS_LABEL[st]}</option>
          ))}
        </select>
        {task.status !== 'done' && (
          <Button onClick={() => move('done')}>
            <Icon name="check" />
            Mark done
          </Button>
        )}
        {confirmDelete ? (
          <span className="ml-auto flex items-center gap-1 text-sm">
            Delete task?
            <Button variant="danger" onClick={() => { s.deleteTask(task.id); close(); s.toast('Task deleted') }}>Delete</Button>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>Keep</Button>
          </span>
        ) : (
          <Button variant="danger" className="ml-auto" onClick={() => setConfirmDelete(true)}>
            <Icon name="trash" />
            Delete
          </Button>
        )}
      </div>
    </Drawer>
  )
}
