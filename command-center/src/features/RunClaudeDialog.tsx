import { useState } from 'react'
import { useStore } from '../state/store'
import type { RunMode } from '../state/types'
import { Button, Dot, Field, Icon, Modal, Segmented, inputClass, textareaClass } from '../components/ui'
import { BranchTag } from '../components/git'
import { branchFor } from '../lib/folders'
import { cx, taskPrompt } from '../lib/util'

export function RunClaudeDialog({ taskId, prompt: presetPrompt }: { taskId?: string; prompt?: string }) {
  const s = useStore()
  const close = () => s.setDialog(null)
  const candidates = s.activeTasks
    .filter((t) => t.id === taskId || (!!t.projectId && t.status === 'pending' && (s.view.name !== 'project' || t.projectId === s.view.projectId)))
    .sort((a, b) => (a.id === taskId ? -1 : b.id === taskId ? 1 : (a.owner === 'claude' ? 0 : 1) - (b.owner === 'claude' ? 0 : 1)))
  const [selected, setSelected] = useState(taskId ?? candidates[0]?.id)
  const task = s.tasks.find((t) => t.id === selected)
  const project = s.projects.find((p) => p.id === task?.projectId)
  const g = task ? s.git[task.projectId ?? ''] : undefined
  const othersRunning = s.tasks.some((t) => t.projectId === task?.projectId && t.id !== task?.id && t.status === 'in_progress')

  const [prompt, setPrompt] = useState(presetPrompt ?? (task ? taskPrompt(task.title, task.description) : ''))
  const [mode, setMode] = useState<RunMode>('desktop')
  const [branchMode, setBranchMode] = useState<'new' | 'current'>('new')
  const [branch, setBranch] = useState(task ? task.session?.branch && task.session.branch !== g?.defaultBranch ? task.session.branch : branchFor(task.title) : '')
  const [worktree, setWorktree] = useState(!!g && (g.dirtyFiles > 0 || othersRunning))
  const [openPr, setOpenPr] = useState(!!g?.remote)

  const pick = (id: string) => {
    setSelected(id)
    const t = s.tasks.find((x) => x.id === id)
    if (!t) return
    setPrompt(taskPrompt(t.title, t.description))
    setBranch(branchFor(t.title))
    const ng = s.git[t.projectId ?? '']
    setOpenPr(!!ng?.remote)
    setWorktree(!!ng && (ng.dirtyFiles > 0 || s.tasks.some((x) => x.projectId === t.projectId && x.id !== t.id && x.status === 'in_progress')))
  }

  const start = () => {
    if (!task) return
    const useNew = !!g?.isRepo && branchMode === 'new'
    s.startClaude(task.id, { prompt: prompt.trim() || task.title, mode, newBranch: useNew ? branch.trim() || branchFor(task.title) : undefined, worktree: useNew && worktree, openPr: useNew && openPr })
    close()
    s.toast(
      mode === 'desktop' ? 'Opening Claude desktop: confirm the folder, then press send' : mode === 'terminal' ? `Claude started in a new terminal · ${project?.name}` : `Claude is working in the background · ${project?.name}`,
      'info',
      { label: 'Open task', run: () => s.openTask(task.id) },
    )
  }

  return (
    <Modal
      title="Run task with Claude"
      width={600}
      onClose={close}
      footer={
        <>
          <span className="mr-auto text-xs text-muted">The task moves to In progress</span>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" onClick={start} disabled={!task}>
            <Icon name="play" size={14} />
            Start Claude
          </Button>
        </>
      }
    >
      {candidates.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-xl bg-app p-4 text-sm text-ink-2">
          No pending tasks here.
          <Button variant="primary" onClick={() => s.setDialog({ type: 'addTask', preset: { owner: 'claude', startNow: true } })}>
            Add a task for Claude
          </Button>
        </div>
      ) : (
        <>
          <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
            <legend className="mb-1.5 text-[13px] font-semibold">Task</legend>
            <div className="flex max-h-[200px] flex-col gap-1.5 overflow-y-auto pr-1">
              {candidates.map((t) => {
                const p = s.projects.find((x) => x.id === t.projectId)
                const on = t.id === selected
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => pick(t.id)}
                    className={cx('flex min-h-13 flex-col items-start gap-0.5 rounded-[10px] px-3 py-2 text-left cursor-pointer', on ? 'border-2 border-accent bg-[#F3F6FE]' : 'border border-line-2 bg-surface hover:bg-app')}
                  >
                    <span className="text-sm font-semibold">{t.title}</span>
                    <span className="flex items-center gap-1.5 text-xs text-muted">
                      {p && <Dot color={p.color} size={8} />}
                      {p?.name} · {t.owner === 'claude' ? 'for Claude' : 'currently yours. Claude takes it over'}
                    </span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold">Runs in</span>
            <span className="rounded-lg bg-app px-3 py-2.5 font-mono text-[13px] break-all">{project?.folder ?? 'No folder linked to this project. Claude starts in your home folder.'}</span>
            {project?.claudeMd !== undefined && <span className="text-xs text-muted">Claude reads this folder's CLAUDE.md first.</span>}
          </div>

          {g?.isRepo ? (
            <fieldset className="m-0 flex flex-col gap-3 rounded-xl border border-line p-3.5">
              <legend className="px-1 text-[13px] font-semibold">Git</legend>
              <Segmented
                label="Branch"
                value={branchMode}
                onChange={setBranchMode}
                options={[
                  { value: 'new', label: 'New branch', hint: `From ${g.defaultBranch}, one per task` },
                  { value: 'current', label: `Current branch`, hint: `Work directly on ${g.currentBranch}` },
                ]}
              />
              {branchMode === 'new' ? (
                <>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="r-branch" className="text-xs text-muted">Branch name</label>
                    <input id="r-branch" value={branch} onChange={(e) => setBranch(e.target.value)} className={inputClass + ' min-h-10 font-mono text-[13px]'} />
                  </div>
                  <label className="flex min-h-10 items-start gap-2.5 text-sm">
                    <input type="checkbox" checked={worktree} onChange={(e) => setWorktree(e.target.checked)} className="mt-0.5 size-[18px] flex-none accent-accent" />
                    <span>
                      Use a separate worktree
                      <span className="block text-xs text-muted">
                        {g.dirtyFiles > 0 ? `You have ${g.dirtyFiles} uncommitted ${g.dirtyFiles === 1 ? 'change' : 'changes'}. ` : othersRunning ? 'Another Claude task is running in this repo. ' : ''}
                        Claude works in its own copy of the repo, so your checkout is not touched.
                      </span>
                    </span>
                  </label>
                  <label className="flex min-h-10 items-start gap-2.5 text-sm">
                    <input type="checkbox" checked={openPr} disabled={!g.remote} onChange={(e) => setOpenPr(e.target.checked)} className="mt-0.5 size-[18px] flex-none accent-accent" />
                    <span>
                      Open a pull request when done
                      <span className="block text-xs text-muted">{g.remote ? `On ${g.remote}, into ${g.defaultBranch}. The task moves to Done when you merge it.` : 'This repo has no remote.'}</span>
                    </span>
                  </label>
                </>
              ) : (
                <p className="m-0 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                  Claude commits straight onto <BranchTag name={g.currentBranch} /> in your checkout. No pull request.
                </p>
              )}
            </fieldset>
          ) : g ? (
            <p className="m-0 rounded-lg bg-app px-3 py-2.5 text-xs leading-snug text-ink-2">This folder is not a Git repository, so Claude edits files in place. Initialize Git from the project's Code tab to get branches and pull requests.</p>
          ) : null}

          <Field label="Prompt" htmlFor="r-prompt">
            <textarea id="r-prompt" rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} className={textareaClass} />
          </Field>
          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-1.5 text-[13px] font-semibold">Where</legend>
            <Segmented
              label="Where"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'desktop', label: 'Claude desktop app', hint: 'Opens a new Code session; confirm the folder and press send' },
                { value: 'background', label: 'In the background', hint: 'Only the board shows progress' },
              ]}
            />
          </fieldset>
        </>
      )}
    </Modal>
  )
}
