import { describe, expect, it, vi } from 'vitest'
import { menuTemplate } from './menu.ts'
import type { MenuItemConstructorOptions } from 'electron'

const submenu = (template: MenuItemConstructorOptions[], label: string) => (template.find((item) => item.label === label)?.submenu ?? []) as MenuItemConstructorOptions[]
const options = { dev: false, onQuitAndStop: () => {} }
const roles = (items: MenuItemConstructorOptions[]) => items.map((item) => item.role).filter(Boolean)

describe('menuTemplate', () => {
  it('T14.08 darwin template has Edit roles', () => {
    const template = menuTemplate({ platform: 'darwin', ...options })
    expect(template.at(-1)).toEqual({ role: 'windowMenu' })
    expect(template.map((item) => item.label).filter(Boolean)).toEqual(['Command Center', 'Edit', 'View'])
    expect(roles(submenu(template, 'Edit'))).toEqual(['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'])
  })

  it('offers reload only in development', () => {
    expect(roles(submenu(menuTemplate({ platform: 'darwin', ...options }), 'View'))).not.toContain('reload')
    expect(roles(submenu(menuTemplate({ platform: 'darwin', ...options, dev: true }), 'View'))).toContain('reload')
  })

  it('win32 keeps the Edit menu for its shortcuts and has no App or Window menu', () => {
    const template = menuTemplate({ platform: 'win32', ...options })
    expect(template.map((item) => item.label)).toEqual(['File', 'Edit', 'View'])
    expect(roles(submenu(template, 'Edit'))).toContain('paste')
  })

  it('T20.06 Windows File menu: Quit and stop Claude… then Quit, never Exit (AC 6)', () => {
    const onQuitAndStop = vi.fn()
    const file = submenu(menuTemplate({ platform: 'win32', ...options, onQuitAndStop }), 'File')
    expect(file.map((item) => item.label)).toEqual(['Quit and stop Claude…', 'Quit'])
    expect(file[1]).toMatchObject({ role: 'quit', label: 'Quit' })
    file[0]!.click!({} as never, undefined, {} as never)
    expect(onQuitAndStop).toHaveBeenCalledTimes(1)
  })

  it('T20.06 macOS Command Center menu: Quit and stop Claude… sits before the system Quit (AC 6)', () => {
    const items = submenu(menuTemplate({ platform: 'darwin', ...options }), 'Command Center')
    const at = items.findIndex((item) => item.label === 'Quit and stop Claude…')
    expect(at).toBeGreaterThan(-1)
    // The system's own Quit keeps its label ("Quit Command Center"): it has a role and no label of ours.
    expect(items[at + 1]).toEqual({ role: 'quit' })
  })

  it('binds neither Cmd+[ nor Cmd+], which the terminal view uses (negative)', () => {
    const all = (items: MenuItemConstructorOptions[]): MenuItemConstructorOptions[] => items.flatMap((item) => [item, ...all((Array.isArray(item.submenu) ? item.submenu : []) as MenuItemConstructorOptions[])])
    for (const platform of ['darwin', 'win32'] as const) {
      for (const item of all(menuTemplate({ platform, ...options, dev: true }))) expect(String(item.accelerator ?? '')).not.toMatch(/[[\]]/)
    }
  })
})
