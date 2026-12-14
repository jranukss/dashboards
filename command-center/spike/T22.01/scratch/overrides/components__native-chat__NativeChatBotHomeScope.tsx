// T22.01 spike: Orca's bot-home wrapper without bots (the cut leaves bots out): it only passes its children through.
/* eslint-disable react/only-export-components -- a stub keeps the shape of the module it stands for */
import type { ReactNode } from 'react'

export const useNativeChatBotHome = (): null => null
export function NativeChatBotHomeScope({ children }: { children: ReactNode; kickoff?: unknown; isVisible?: boolean }): ReactNode {
  return children
}
