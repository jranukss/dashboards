import { useEffect, useState } from 'react'
import type { ChecksState, GitState, PullRequest } from '../state/types'
import { RECENT_FOLDERS, inspectFolder } from '../lib/folders'
import { Icon, inputClass } from './ui'
import { useStore } from '../state/store'
import { cx } from '../lib/util'

const checksStyle: Record<ChecksState, string> = {
  running: 'bg-[#FFF4D6] text-[#7A5300]',
  passing: 'bg-done-soft text-done-ink',
  failing: 'bg-[#FDE4E1] text-[#9A1F14]',
}
const checksLabel: Record<ChecksState, string> = { running: 'Checks running', passing: 'Checks passing', failing: 'Checks failing' }

export function ChecksPill({ checks }: { checks: ChecksState }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-md px-1.5 py-px text-xs font-semibold whitespace-nowrap', checksStyle[checks])}>
      {checks === 'running' && <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-current" />}
      {checksLabel[checks]}
    </span>
  )
}

export function PrStatePill({ pr }: { pr: PullRequest }) {
  if (pr.state === 'merged') return <span className="rounded-md bg-review-soft px-1.5 py-px text-xs font-semibold text-review-ink">Merged</span>
  if (pr.state === 'closed') return <span className="rounded-md bg-pending-soft px-1.5 py-px text-xs font-semibold text-pending-ink">Closed</span>
  return <ChecksPill checks={pr.checks} />
}

export function PrBadge({ pr }: { pr: PullRequest }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <span className="inline-flex items-center gap-1 font-mono font-medium text-ink-2">
        <PrIcon />#{pr.number}
      </span>
      <PrStatePill pr={pr} />
    </span>
  )
}

export function BranchTag({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cx('inline-flex max-w-full items-center gap-1 truncate rounded-md bg-app px-1.5 py-px font-mono text-xs text-ink-2', className)}>
      <BranchIcon />
      <span className="truncate">{name}</span>
    </span>
  )
}

export function BranchIcon({ size = 12 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="flex-none">
      <circle cx="6" cy="5" r="2" />
      <circle cx="6" cy="19" r="2" />
      <circle cx="18" cy="7" r="2" />
      <path d="M6 7v10M18 9c0 5-6 4-12 8" />
    </svg>
  )
}

export function PrIcon({ size = 12 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="flex-none">
      <circle cx="6" cy="5" r="2" />
      <circle cx="6" cy="19" r="2" />
      <circle cx="18" cy="19" r="2" />
      <path d="M6 7v10M18 17V9a3 3 0 0 0-3-3h-4M13 3l-3 3 3 3" />
    </svg>
  )
}

/** One-line description of what is in a folder. */
export function FolderSummary({ git }: { git: GitState }) {
  return git.isRepo ? (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-2">
      <span className="inline-flex items-center gap-1 font-semibold text-done-ink">
        <Icon name="check" size={13} strokeWidth={2.6} />
        Git repository
      </span>
      {git.remote && <span className="font-mono text-xs">{git.remote}</span>}
      <BranchTag name={git.currentBranch} />
    </span>
  ) : (
    <span className="text-[13px] text-ink-2">
      <span className="font-semibold">Plain folder</span>, not a Git repository. Claude edits files in place.
    </span>
  )
}

/**
 * Folder input with suggestions and a live look at what is inside.
 * In the desktop app "Browse…" opens the system folder picker.
 */
export function FolderPicker({ id, value, onChange, onInspected }: { id: string; value: string; onChange: (v: string) => void; onInspected?: (g: GitState | null) => void }) {
  const [open, setOpen] = useState(false)
  // Real folders from ~/.claude when the local API is running; sample folders otherwise.
  const { claudeFolders } = useStore()
  const recent = claudeFolders.length ? claudeFolders.map((f) => f.folder) : RECENT_FOLDERS
  const [git, setGit] = useState<GitState | null>(null)
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    const v = value.trim()
    if (!/^([a-zA-Z]:[\\/]|\/|~)/.test(v)) {
      setGit(null)
      onInspected?.(null)
      return
    }
    setChecking(true)
    const t = setTimeout(() => {
      const g = inspectFolder(v)
      setGit(g)
      setChecking(false)
      onInspected?.(g)
    }, 500)
    return () => clearTimeout(t)
  }, [value]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder="C:\Users\Juan Ramirez\code\my-app" className={inputClass + ' font-mono text-[13px]'} autoComplete="off" />
        <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="inline-flex min-h-11 flex-none items-center gap-1.5 rounded-[10px] border border-line-2 bg-surface px-3 text-sm font-semibold hover:bg-app cursor-pointer">
          <Icon name="folder" />
          Browse…
        </button>
      </div>
      {open && (
        <div className="cc-in flex flex-col rounded-[10px] border border-line bg-surface p-1.5 shadow-sm">
          <span className="px-2 py-1 text-xs text-muted">Folders you have used with Claude</span>
          {recent.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                onChange(f)
                setOpen(false)
              }}
              className="flex min-h-10 items-center gap-2 rounded-md px-2 text-left font-mono text-[13px] hover:bg-app cursor-pointer"
            >
              <Icon name="folder" size={14} className="text-muted" />
              {f}
            </button>
          ))}
        </div>
      )}
      <div aria-live="polite" className="min-h-6">
        {checking && <span className="text-[13px] text-muted">Looking inside the folder…</span>}
        {!checking && git && (
          <div className="flex flex-col gap-1.5 rounded-[10px] bg-app px-3 py-2.5">
            <FolderSummary git={git} />
            <span className="text-xs text-muted">Context Claude will read: {git.contextFiles.join(', ')}</span>
          </div>
        )}
      </div>
    </div>
  )
}
