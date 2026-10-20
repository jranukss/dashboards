import { useEffect } from 'react'

export type ThemeSetting = 'system' | 'light' | 'dark'

const darkQuery = '(prefers-color-scheme: dark)'

/**
 * Sets `data-theme` on <html> (tokens.css reads it). Light and Dark pin the theme; System follows
 * the Windows colour scheme and switches live when it changes (Q-017).
 */
export function useTheme(setting: ThemeSetting) {
  useEffect(() => {
    const root = document.documentElement
    if (setting !== 'system') {
      root.dataset.theme = setting
      return
    }
    const media = window.matchMedia(darkQuery)
    const apply = () => {
      root.dataset.theme = media.matches ? 'dark' : 'light'
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [setting])
}
