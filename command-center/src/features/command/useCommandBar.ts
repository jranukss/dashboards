import { createContext, useContext } from 'react'

export interface CommandBarControl {
  openCommandBar(): void
}

// Without the provider (a page rendered on its own in a test) opening does nothing.
export const CommandBarContext = createContext<CommandBarControl>({ openCommandBar() {} })

/** Opens the command bar from anywhere in the app: Home's trigger; Ctrl K is handled by the provider itself. */
export const useCommandBar = () => useContext(CommandBarContext)
