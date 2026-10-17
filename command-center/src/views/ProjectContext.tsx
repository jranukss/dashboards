import { useState } from 'react'
import { useStore } from '../state/store'
import { PROJECT_COLORS } from '../state/seed'
import type { GitState } from '../state/types'
import { Button, Card, Field, Icon, inputClass, textareaClass } from '../components/ui'
import type { Project } from '../state/types'
import { FolderPicker, FolderSummary } from '../components/git'
import { inspectFolder } from '../lib/folders'
import { cx } from '../lib/util'
import { CloseProjectButton } from '../features/CloseProject'

const FILE_HINT: Record<string, string> = {
  'README.md': 'What the project is',
  'SPEC.md': 'Product spec',
  'package.json': 'Scripts and dependencies',
  'todo.md': 'Your notes',
}

export function ProjectContext({ projectId }: { projectId: string }) {
  const s = useStore()
  const project = s.projects.find((p) => p.id === projectId)!
  const g = s.git[projectId]
  const [name, setName] = useState(project.name)
  const [changingFolder, setChangingFolder] = useState(false)
  const [folder, setFolder] = useState(project.folder ?? '')
  const [inspected, setInspected] = useState<GitState | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const otherFiles = g?.contextFiles.filter((f) => f !== 'CLAUDE.md') ?? []

  return (
    <div className="flex flex-wrap items-start gap-6">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <ClaudeMdEditor projectId={projectId} />

        <Card className="flex flex-col gap-1 p-5">
          <h2 className="m-0 mb-1 text-base font-bold">Other files Claude reads here</h2>
          {otherFiles.map((f) => (
            <div key={f} className="flex items-center gap-3 border-t border-[#EEF0F3] py-2.5 first:border-t-0">
              <Icon name="notes" className="text-muted" />
              <span className="font-mono text-[13px] font-medium">{f}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-muted">{FILE_HINT[f] ?? 'Project file'}</span>
              <Button variant="ghost" size="sm" className="min-h-9" onClick={() => s.toast(`Opening ${f}`, 'info')}>
                Open
              </Button>
            </div>
          ))}
          <p className="m-0 mt-2 text-xs leading-snug text-muted">CLAUDE.md is loaded automatically. Claude opens these when it needs them, and reads the rest of the folder as it works.</p>
        </Card>
      </div>

      <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
        <Card className="flex flex-col gap-3 p-5">
          <h2 className="m-0 text-base font-bold">Folder</h2>
          {!changingFolder ? (
            <>
              <span className="font-mono text-[13px] break-all">{project.folder ?? 'No folder yet'}</span>
              {g && <FolderSummary git={g} />}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" className="min-h-9" onClick={() => setChangingFolder(true)}>
                  {project.folder ? 'Change folder' : 'Choose folder'}
                </Button>
                {project.folder && (
                  <Button size="sm" className="min-h-9" onClick={() => s.toast(`Opening ${project.folder} in Explorer`, 'info')}>
                    <Icon name="folder" size={13} />
                    Open
                  </Button>
                )}
              </div>
            </>
          ) : (
            <>
              <FolderPicker id="ctx-folder" value={folder} onChange={setFolder} onInspected={setInspected} />
              <div className="flex gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  className="min-h-9"
                  disabled={!folder.trim()}
                  onClick={() => {
                    s.updateProject(projectId, { folder: folder.trim() }, inspected ?? inspectFolder(folder.trim()))
                    setChangingFolder(false)
                    s.toast('Folder updated')
                  }}
                >
                  Use this folder
                </Button>
                <Button size="sm" className="min-h-9" onClick={() => { setChangingFolder(false); setFolder(project.folder ?? '') }}>
                  Cancel
                </Button>
              </div>
            </>
          )}
        </Card>

        <Card className="flex flex-col gap-3 p-5">
          <h2 className="m-0 text-base font-bold">Project</h2>
          <Field label="Name" htmlFor="ctx-name">
            <input id="ctx-name" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name.trim() !== project.name && s.updateProject(projectId, { name: name.trim() })} className={inputClass} />
          </Field>
          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-2 text-[13px] font-semibold">Color</legend>
            <div className="flex flex-wrap gap-2">
              {PROJECT_COLORS.map((c) => (
                <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={project.color === c} onClick={() => s.updateProject(projectId, { color: c })} className={cx('size-10 rounded-[10px] cursor-pointer', project.color === c ? 'ring-2 ring-ink ring-offset-2' : '')} style={{ background: c }} />
              ))}
            </div>
          </fieldset>
          {!project.closedAt && (
            <div className="flex flex-col gap-2 border-t border-line pt-3">
              <p className="m-0 text-[13px] text-muted">Finished with it? Archiving hides it and keeps everything. Delete removes it for good.</p>
              <CloseProjectButton projectId={projectId} className="self-start" />
            </div>
          )}
          <div className="border-t border-line pt-3">
            {confirmDelete ? (
              <div className="flex flex-col gap-2 text-sm">
                <span>Delete {project.name} and its tasks? The folder on disk is not touched.</span>
                <div className="flex gap-2">
                  <Button variant="danger" onClick={() => { s.deleteProject(projectId); s.setView({ name: 'home' }); s.toast(`Deleted ${project.name}`) }}>
                    Delete project
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirmDelete(false)}>Keep</Button>
                </div>
              </div>
            ) : (
              <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                <Icon name="trash" />
                Delete project
              </Button>
            )}
          </div>
        </Card>
      </aside>
    </div>
  )
}

const starter = (p: Project) => `# ${p.name}

What this project is and who it is for.

## How to work here
- 

## Don't
- 
`

/** Editor for <folder>/CLAUDE.md. Claude Code loads this file at the start of every conversation in the folder. */
function ClaudeMdEditor({ projectId }: { projectId: string }) {
  const s = useStore()
  const project = s.projects.find((p) => p.id === projectId)!
  const saved = project.claudeMd
  const [text, setText] = useState(saved ?? '')
  const [editing, setEditing] = useState(false)
  const exists = saved !== undefined
  const dirty = text !== (saved ?? '')
  const closed = !!project.closedAt
  const path = project.folder ? `${project.folder.replace(/[\\/]+$/, '')}\\CLAUDE.md` : undefined

  const save = (content: string) => {
    const g = s.git[projectId]
    const nextGit = g && !g.contextFiles.includes('CLAUDE.md') ? { ...g, contextFiles: ['CLAUDE.md', ...g.contextFiles], dirtyFiles: g.dirtyFiles + (g.isRepo ? 1 : 0) } : undefined
    s.updateProject(projectId, { claudeMd: content }, nextGit)
    setText(content)
  }

  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="m-0 font-mono text-base font-bold">CLAUDE.md</h2>
        <span className="min-w-0 flex-1 text-xs text-muted">Instructions Claude reads at the start of every conversation in this project: tasks you run from here and sessions you open in a terminal.</span>
      </div>
      {!project.folder ? (
        <p className="m-0 text-sm text-ink-2">Choose a folder for this project first. CLAUDE.md lives in that folder.</p>
      ) : !exists && !editing ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-line-2 p-4">
          <p className="m-0 text-sm text-ink-2">This folder has no CLAUDE.md yet. Add one to tell Claude what the project is, how to work in it, and what to avoid.</p>
          {!closed && (
            <Button variant="primary" onClick={() => { setText(starter(project)); setEditing(true) }}>
              <Icon name="plus" size={14} />
              Create CLAUDE.md
            </Button>
          )}
        </div>
      ) : (
        <>
          <label htmlFor="ctx-claudemd" className="sr-only">CLAUDE.md</label>
          <textarea
            id="ctx-claudemd"
            rows={14}
            value={text}
            readOnly={closed}
            spellCheck={false}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 's') {
                e.preventDefault()
                if (dirty && !closed) { save(text); s.toast('Saved CLAUDE.md') }
              }
            }}
            className={cx(textareaClass, 'font-mono text-[13px]')}
          />
          <div className="flex flex-wrap items-center gap-2">
            {!closed && (
              <>
                <Button variant="primary" disabled={!dirty} onClick={() => { save(text); setEditing(false); s.toast(exists ? 'Saved CLAUDE.md' : 'Created CLAUDE.md in the project folder') }}>
                  {exists ? 'Save' : 'Create file'}
                </Button>
                {(dirty || !exists) && (
                  <Button variant="ghost" onClick={() => { setText(saved ?? ''); setEditing(false) }}>
                    {exists ? 'Discard changes' : 'Cancel'}
                  </Button>
                )}
              </>
            )}
            <span className="ml-auto min-w-0 truncate font-mono text-xs text-muted" title={path}>
              {dirty ? 'Unsaved changes · ' : ''}{path}
            </span>
          </div>
          <p className="m-0 text-xs leading-snug text-muted">Changes apply to the next conversation. Running sessions keep the version they started with.</p>
        </>
      )}
    </Card>
  )
}
