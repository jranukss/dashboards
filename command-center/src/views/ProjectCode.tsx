import { useState } from 'react'
import { useStore } from '../state/store'
import type { PullRequest } from '../state/types'
import { Button, Card, Icon, OwnerTag } from '../components/ui'
import { BranchIcon, BranchTag, PrIcon, PrStatePill } from '../components/git'
import { ago, cx } from '../lib/util'

function PrRow({ projectId, pr }: { projectId: string; pr: PullRequest }) {
  const s = useStore()
  const task = s.tasks.find((t) => t.id === pr.taskId)
  const g = s.git[projectId]
  const [confirmClose, setConfirmClose] = useState(false)
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#EEF0F3] py-3 first:border-t-0">
      <span className={cx('flex size-8 flex-none items-center justify-center rounded-lg', pr.state === 'merged' ? 'bg-review-soft text-review-ink' : pr.state === 'closed' ? 'bg-pending-soft text-muted' : 'bg-done-soft text-done-ink')}>
        <PrIcon size={16} />
      </span>
      <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[13px] text-muted">#{pr.number}</span>
          <span className="text-sm font-semibold">{pr.title}</span>
          <PrStatePill pr={pr} />
          {pr.state === 'open' && pr.review === 'approved' && <span className="rounded-md bg-done-soft px-1.5 py-px text-xs font-semibold text-done-ink">Approved</span>}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <BranchTag name={pr.branch} />
          <span>→ {pr.base}</span>
          <span>
            <span className="text-done-ink">+{pr.additions}</span> <span className="text-danger">−{pr.deletions}</span> · {pr.files} files
          </span>
          <span>· {pr.state === 'open' ? 'opened' : pr.state} {ago(pr.state === 'open' ? pr.createdAt : pr.updatedAt, s.now)}</span>
          {task && (
            <button type="button" onClick={() => s.openTask(task.id)} className="inline-flex items-center gap-1 text-accent hover:underline cursor-pointer">
              Task: {task.title}
            </button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" className="min-h-9" onClick={() => s.toast(`Opening ${g?.remote}/pull/${pr.number}`, 'info')}>
          <Icon name="external" size={13} />
          GitHub
        </Button>
        {pr.state === 'open' && pr.checks === 'failing' && task?.session && (
          <Button size="sm" className="min-h-9" onClick={() => { s.fixChecks(task.id); s.toast(`Claude is fixing the checks on #${pr.number}`, 'info') }}>
            Ask Claude to fix
          </Button>
        )}
        {pr.state === 'open' &&
          (confirmClose ? (
            <>
              <Button variant="danger" size="sm" className="min-h-9" onClick={() => { s.closePr(projectId, pr.number); s.toast(`Closed #${pr.number}`) }}>
                Close PR
              </Button>
              <Button variant="ghost" size="sm" className="min-h-9" onClick={() => setConfirmClose(false)}>Keep</Button>
            </>
          ) : (
            <Button variant="ghost" size="sm" className="min-h-9" onClick={() => setConfirmClose(true)}>Close</Button>
          ))}
        {pr.state === 'open' && (
          <Button
            variant="dark"
            size="sm"
            className="min-h-9"
            disabled={pr.checks !== 'passing'}
            title={pr.checks === 'passing' ? undefined : 'Checks must pass first'}
            onClick={() => { s.mergePr(projectId, pr.number); s.toast(`Merged #${pr.number} into ${pr.base}${task ? '. Task moved to Done.' : ''}`) }}
          >
            Merge
          </Button>
        )}
      </div>
    </div>
  )
}

export function ProjectCode({ projectId }: { projectId: string }) {
  const s = useStore()
  const g = s.git[projectId]
  const project = s.projects.find((p) => p.id === projectId)
  const [showClosed, setShowClosed] = useState(false)

  if (!g || !g.isRepo)
    return (
      <Card className="flex max-w-[640px] flex-col items-start gap-3 p-6">
        <h2 className="m-0 text-base font-bold">This folder is not a Git repository</h2>
        <p className="m-0 text-sm leading-relaxed text-ink-2">
          Claude can still work here: it edits the files in place, and you review the changes yourself. Turn the folder into a repo to get branches, worktrees and pull requests.
        </p>
        <span className="font-mono text-[13px] text-muted">{project?.folder}</span>
        <Button variant="primary" onClick={() => { s.initGit(projectId); s.toast('Initialized a Git repository on main') }}>
          Initialize Git here
        </Button>
      </Card>
    )

  const open = g.prs.filter((p) => p.state === 'open')
  const closed = g.prs.filter((p) => p.state !== 'open')
  const branches = g.branches.slice().sort((a, b) => (a.name === g.defaultBranch ? -1 : b.name === g.defaultBranch ? 1 : b.updatedAt - a.updatedAt))

  return (
    <div className="flex flex-wrap items-start gap-6">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <Card className="p-5">
          <div className="mb-2 flex items-center gap-2">
            <h2 className="m-0 flex-1 text-base font-bold">Pull requests</h2>
            <span className="text-xs text-muted">from GitHub · {g.remote}</span>
          </div>
          {open.length === 0 && <p className="m-0 py-2 text-sm text-ink-2">No open pull requests. When Claude finishes a task on its own branch, it opens one here.</p>}
          {open.map((pr) => (
            <PrRow key={pr.number} projectId={projectId} pr={pr} />
          ))}
          {closed.length > 0 && (
            <button type="button" aria-expanded={showClosed} onClick={() => setShowClosed((v) => !v)} className="mt-2 min-h-10 text-[13px] font-semibold text-accent hover:underline cursor-pointer">
              {showClosed ? 'Hide' : 'Show'} {closed.length} merged or closed
            </button>
          )}
          {showClosed && closed.map((pr) => <PrRow key={pr.number} projectId={projectId} pr={pr} />)}
        </Card>

        <Card className="p-5">
          <h2 className="m-0 mb-2 text-base font-bold">Recent commits</h2>
          <ol className="m-0 flex list-none flex-col p-0">
            {g.commits.slice(0, 10).map((c) => (
              <li key={c.sha + c.at} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#EEF0F3] py-2.5 text-[13px] first:border-t-0">
                <span className="font-mono text-muted">{c.sha.slice(0, 7)}</span>
                <span className="min-w-0 flex-1 font-medium">{c.message}</span>
                <OwnerTag owner={c.author} />
                <BranchTag name={c.branch} />
                <span className="w-20 text-right text-xs text-muted">{ago(c.at, s.now)}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
        <Card className="flex flex-col gap-3 p-5">
          <h2 className="m-0 text-base font-bold">Working copy</h2>
          <dl className="m-0 grid grid-cols-[120px_1fr] gap-x-3 gap-y-2 text-[13px]">
            <dt className="text-muted">Folder</dt>
            <dd className="m-0 font-mono break-all">{project?.folder}</dd>
            <dt className="text-muted">Checked out</dt>
            <dd className="m-0"><BranchTag name={g.currentBranch} /></dd>
            <dt className="text-muted">Default branch</dt>
            <dd className="m-0 font-mono">{g.defaultBranch}</dd>
            <dt className="text-muted">Uncommitted</dt>
            <dd className="m-0">{g.dirtyFiles ? `${g.dirtyFiles} changed ${g.dirtyFiles === 1 ? 'file' : 'files'}` : 'Clean'}</dd>
            <dt className="text-muted">Remote</dt>
            <dd className="m-0 font-mono">{g.remote ?? 'None'}</dd>
          </dl>
          {g.dirtyFiles > 0 && <p className="m-0 rounded-lg bg-wait-bg px-3 py-2 text-xs leading-snug text-[#5C3300]">You have uncommitted changes. New Claude tasks use their own worktree so they do not touch them.</p>}
        </Card>

        <Card className="flex flex-col gap-1 p-5">
          <h2 className="m-0 mb-1 text-base font-bold">Branches</h2>
          {branches.map((b) => {
            const task = s.tasks.find((t) => t.id === b.taskId)
            return (
              <div key={b.name} className="flex flex-col gap-1 border-t border-[#EEF0F3] py-2.5 first:border-t-0">
                <div className="flex items-center gap-2">
                  <span className="flex min-w-0 flex-1 items-center gap-1.5 font-mono text-[13px]">
                    <BranchIcon />
                    <span className="truncate">{b.name}</span>
                  </span>
                  {b.name === g.defaultBranch ? (
                    <span className="text-xs text-muted">default</span>
                  ) : (
                    <span className="font-mono text-xs text-muted" title={`${b.ahead} ahead, ${b.behind} behind ${g.defaultBranch}`}>
                      ↑{b.ahead} ↓{b.behind}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                  {task ? (
                    <button type="button" onClick={() => s.openTask(task.id)} className="text-accent hover:underline cursor-pointer">
                      {task.title}
                    </button>
                  ) : (
                    <span>No task</span>
                  )}
                  <span>· {ago(b.updatedAt, s.now)}</span>
                  {b.worktree && <span title={b.worktree}>· worktree</span>}
                </div>
              </div>
            )
          })}
        </Card>
      </aside>
    </div>
  )
}
