import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useMatch } from 'react-router'
import { useAddTaskDialog } from '../dialogs/useAddTaskDialog.ts'
import { CommandBarContext } from '../command/useCommandBar.ts'
import { CommandBar, COMMAND_BAR_LABEL, INPUT_ID } from './CommandBar.tsx'

/**
 * Holds the one command bar and opens it on Ctrl+K from anywhere, text fields included (design-spec "Global"). Another dialog
 * open means nothing happens: dialogs are never stacked. Edit in form closes the bar before Add task opens, so Add task
 * remembers the page's own control as the one to give focus back to.
 */
export function CommandBarProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const { openAddTask } = useAddTaskDialog()
  const projectId = useMatch('/projects/:id/*')?.params.id
  const control = useMemo(() => ({ openCommandBar: () => setOpen(true) }), [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'k') return
      // The browser's own Ctrl+K (search, address bar) is not wanted here.
      e.preventDefault()
      if (document.querySelector(`.cc-dialog-scrim > :not([aria-label="${COMMAND_BAR_LABEL}"])`)) return
      if (open) document.getElementById(INPUT_ID)?.focus()
      else setOpen(true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  return (
    <CommandBarContext value={control}>
      {children}
      {open && (
        <CommandBar
          projectId={projectId}
          onClose={() => setOpen(false)}
          onEditInForm={(title) => {
            flushSync(() => setOpen(false))
            openAddTask({ title, ...(projectId && { projectId }) })
          }}
        />
      )}
    </CommandBarContext>
  )
}
