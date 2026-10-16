import { useStore } from '../state/store'
import type { Task } from '../state/types'
import { Button, Icon } from '../components/ui'
import { BranchTag, PrIcon, PrStatePill } from '../components/git'
import { ago } from '../lib/util'

/** Branch, worktree and pull request for a task. Hidden when Claude has not started or the folder is not a repo. */
export function CodeSection({ task }: { task: Task }) {
  const s = useStore()
  const g = s.git[task.projectId ?? '']
  const session = task.session
  if (!g?.isRepo || !session?.branch) return null
  const pr = task.pr ? g.prs.find((p) => p.number === task.pr) : undefined
  const branch = g.branches.find((b) => b.name === session.branch)
  const onDefault = session.branch === g.defaultBranch
  const canOpenPr = !pr && !onDefault && !!branch && (task.status === 'review' || task.status === 'waiting' || task.status === 'in_progress')

  return (
    <section aria-labelledby="code-h" className="flex flex-col gap-2.5">
      <h2 id="code-h" className="m-0 text-sm font-bold">
        Code
      </h2>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
        <BranchTag name={session.branch} />
        {branch && !onDefault && (
          <span className="font-mono text-xs text-muted">
            ↑{branch.ahead} ↓{branch.behind} vs {g.defaultBranch}
          </span>
        )}
        {onDefault && <span className="text-xs text-muted">Claude works directly on the default branch</span>}
        {!branch && !onDefault && <span className="text-xs text-muted">branch deleted after merge</span>}
      </div>
      {session.worktree && (
        <div className="text-xs text-muted">
          Worktree: <span className="font-mono break-all">{session.worktree}</span>
        </div>
      )}

      {pr && (
        <div className="flex flex-col gap-2.5 rounded-xl border border-line p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <PrIcon size={15} />
            <span className="font-mono text-[13px] text-muted">#{pr.number}</span>
            <span className="text-sm font-semibold">{pr.title}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <PrStatePill pr={pr} />
            {pr.state === 'open' && <span>{pr.review === 'approved' ? 'Approved' : pr.review === 'changes' ? 'Changes requested' : 'No review yet'}</span>}
            <span>
              <span className="text-done-ink">+{pr.additions}</span> <span className="text-danger">−{pr.deletions}</span> · {pr.files} files
            </span>
            <span>· {pr.state === 'open' ? `opened ${ago(pr.createdAt, s.now)}` : `${pr.state} ${ago(pr.updatedAt, s.now)}`}</span>
          </div>
          {pr.state === 'open' && pr.checks === 'failing' && <p className="m-0 rounded-lg bg-[#FDE4E1] px-3 py-2 text-xs text-[#7A1A10]">2 checks failed: unit tests and lint. Ask Claude to look at the logs and push a fix.</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" className="min-h-9" onClick={() => s.toast(`Opening ${g.remote}/pull/${pr.number}`, 'info')}>
              <Icon name="external" size={13} />
              View on GitHub
            </Button>
            {pr.state === 'open' && pr.checks === 'failing' && task.status !== 'in_progress' && (
              <Button size="sm" className="min-h-9" onClick={() => { s.fixChecks(task.id); s.toast(`Claude is fixing the checks on #${pr.number}`, 'info') }}>
                Ask Claude to fix
              </Button>
            )}
            {pr.state === 'open' && (
              <Button
                variant="dark"
                size="sm"
                className="min-h-9"
                disabled={pr.checks !== 'passing'}
                title={pr.checks === 'passing' ? undefined : 'Checks must pass first'}
                onClick={() => { s.mergePr(task.projectId!, pr.number); s.toast(`Merged #${pr.number} into ${pr.base}. Task moved to Done.`) }}
              >
                Merge into {pr.base}
              </Button>
            )}
          </div>
        </div>
      )}

      {canOpenPr && g.remote && (
        <Button size="sm" className="min-h-9 self-start" onClick={() => { s.createPr(task.id); s.toast('Pull request opened. Checks are running.', 'info') }}>
          <PrIcon size={13} />
          Open pull request
        </Button>
      )}
    </section>
  )
}
