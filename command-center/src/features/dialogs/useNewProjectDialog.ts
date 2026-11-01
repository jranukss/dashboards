import { createContext, useContext } from 'react'

export interface NewProjectDialogControl {
  open(): void
}

// Without a provider (a page rendered on its own in a test) opening does nothing.
export const NewProjectContext = createContext<NewProjectDialogControl>({ open() {} })

/** Opens the New project dialog from anywhere in the app: the sidebar now, Home's EmptyState later (T09.01). */
export const useNewProjectDialog = () => useContext(NewProjectContext)
