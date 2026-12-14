// T22.01 spike: Orca's Antigravity sign-in context left out (other agents): nobody provides it, so readers get null.
/* eslint-disable react/only-export-components -- a stub keeps the shape of the module it stands for */
import { createContext, type ReactNode } from 'react'

export const NativeChatAntigravityAuthContext = createContext<null>(null)
export const useNativeChatAntigravityAuth = (): null => null
export const NativeChatAntigravityAuthProvider = ({ children }: { children: ReactNode; target?: unknown }): ReactNode => children
