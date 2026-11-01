import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { NewProjectDialog } from './NewProjectDialog.tsx'
import { NewProjectContext } from './useNewProjectDialog.ts'

/**
 * Holds the one New project dialog. `onDone` runs when the dialog closes (the shell uses it to close its
 * mobile menu, which the dialog was opened from).
 */
export function NewProjectProvider({ children, onDone }: { children: ReactNode; onDone?: () => void }) {
  const [shown, setShown] = useState(false)
  const control = useMemo(() => ({ open: () => setShown(true) }), [])
  return (
    <NewProjectContext value={control}>
      {children}
      {shown && (
        <NewProjectDialog
          onClose={() => {
            setShown(false)
            onDone?.()
          }}
        />
      )}
    </NewProjectContext>
  )
}
