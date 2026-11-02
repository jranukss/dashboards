import { createContext, useContext } from 'react'

export interface CommandBarControl {
  openCommandBar(): void
}

// Until the command bar is built (T11.02) and provides this, opening does nothing.
export const CommandBarContext = createContext<CommandBarControl>({ openCommandBar() {} })

/** Opens the command bar from anywhere in the app: Home's trigger now, Ctrl K later (T11.02). */
export const useCommandBar = () => useContext(CommandBarContext)
