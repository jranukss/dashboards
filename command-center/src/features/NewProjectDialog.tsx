import { useState } from 'react'
import { useStore } from '../state/store'
import { PROJECT_COLORS } from '../state/seed'
import type { GitState } from '../state/types'
import { Button, Field, Modal, inputClass, textareaClass } from '../components/ui'
import { FolderPicker } from '../components/git'
import { folderName, inspectFolder } from '../lib/folders'
import { cx } from '../lib/util'

export function NewProjectDialog() {
  const s = useStore()
  const close = () => s.setDialog(null)
  const [folder, setFolder] = useState('')
  const [name, setName] = useState('')
  const [nameTouched, setNameTouched] = useState(false)
  const [color, setColor] = useState(PROJECT_COLORS[s.projects.length % PROJECT_COLORS.length])
  const [claudeMd, setClaudeMd] = useState('')
  const [git, setGit] = useState<GitState | null>(null)
  const [error, setError] = useState('')

  const pickFolder = (v: string) => {
    setFolder(v)
    setError('')
    if (!nameTouched) {
      const n = folderName(v)
      setName(n ? n.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '')
    }
  }

  const create = () => {
    if (!folder.trim()) return setError('Choose the folder this project lives in.')
    if (!name.trim()) return setError('Give the project a name.')
    const id = s.addProject({ name: name.trim(), color, folder: folder.trim(), claudeMd: claudeMd.trim() ? claudeMd.trim() + '\n' : undefined }, git ?? inspectFolder(folder.trim()))
    close()
    s.setView({ name: 'project', projectId: id })
    s.toast(`Project ${name.trim()} created`)
  }

  return (
    <Modal
      title="New project"
      width={580}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" onClick={create}>
            Create project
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
        <Field label="Folder" htmlFor="p-folder" hint="where the work lives: a repo or any folder">
          <FolderPicker id="p-folder" value={folder} onChange={pickFolder} onInspected={setGit} />
        </Field>
        <Field label="Name" htmlFor="p-name">
          <input
            id="p-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setNameTouched(true)
              setError('')
            }}
            placeholder="Taken from the folder name"
            className={inputClass}
          />
        </Field>
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2 text-[13px] font-semibold">Color</legend>
          <div className="flex gap-2">
            {PROJECT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Color ${c}`}
                aria-pressed={color === c}
                onClick={() => setColor(c)}
                className={cx('size-11 rounded-[10px] cursor-pointer', color === c ? 'ring-2 ring-ink ring-offset-2' : '')}
                style={{ background: c }}
              />
            ))}
          </div>
        </fieldset>
        <Field label="Instructions for Claude" htmlFor="p-claudemd" hint="optional, saved as CLAUDE.md in the folder">
          <textarea id="p-claudemd" rows={4} value={claudeMd} onChange={(e) => setClaudeMd(e.target.value)} placeholder="What this project is, how to work in it, and anything Claude should always or never do. Claude reads this at the start of every conversation here." className={cx(textareaClass, 'font-mono text-[13px]')} />
        </Field>
        {error && (
          <p role="alert" className="m-0 text-[13px] text-danger">
            {error}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}
