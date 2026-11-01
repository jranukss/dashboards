import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { AddTaskDialog } from './AddTaskDialog.tsx'
import { AddTaskContext } from './useAddTaskDialog.ts'
import type { AddTaskPreset } from './useAddTaskDialog.ts'

/** Holds the one Add task dialog, so every Add task button opens the same form. */
export function AddTaskProvider({ children }: { children: ReactNode }) {
  const [preset, setPreset] = useState<AddTaskPreset>()
  const control = useMemo(() => ({ openAddTask: (next: AddTaskPreset = {}) => setPreset(next) }), [])
  return (
    <AddTaskContext value={control}>
      {children}
      {preset && <AddTaskDialog preset={preset} onClose={() => setPreset(undefined)} />}
    </AddTaskContext>
  )
}
