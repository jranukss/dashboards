import type { ReactNode } from 'react'
import { useFields } from '../data/cache.ts'
import { useTheme } from '../ds/theme'

/**
 * What every page of the app shares: the data cache (its first subscription opens the event stream) and the theme,
 * which follows Settings → Theme (System until the settings arrive).
 */
export function Providers({ children }: { children: ReactNode }) {
  useTheme(useFields().settings?.theme ?? 'system')
  return children
}
