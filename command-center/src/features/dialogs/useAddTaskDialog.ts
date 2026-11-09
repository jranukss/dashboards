import { createContext, useContext } from 'react'

/** Where the Add task dialog starts. `projectId`: a project's id, `null` for No project, left out for the last project used. `title`: what the command bar's Edit in form carries over. */
export interface AddTaskPreset {
  projectId?: string | null
  title?: string
}

export interface AddTaskDialogControl {
  openAddTask(preset?: AddTaskPreset): void
}

// Without a provider (a page rendered on its own in a test) opening does nothing.
export const AddTaskContext = createContext<AddTaskDialogControl>({ openAddTask() {} })

/** Opens the Add task dialog from anywhere in the app: page headers, the Pending lane and the EmptyStates (R-TASK-3). */
export const useAddTaskDialog = () => useContext(AddTaskContext)
