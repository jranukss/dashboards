import { describe, expect, it } from 'vitest'
import { menuTemplate } from './menu.ts'
import type { MenuItemConstructorOptions } from 'electron'

const submenu = (template: MenuItemConstructorOptions[], label: string) => (template.find((item) => item.label === label)?.submenu ?? []) as MenuItemConstructorOptions[]
const roles = (items: MenuItemConstructorOptions[]) => items.map((item) => item.role).filter(Boolean)

describe('menuTemplate', () => {
  it('T14.08 darwin template has Edit roles', () => {
    const template = menuTemplate({ platform: 'darwin', dev: false })
    expect(template[0]).toEqual({ role: 'appMenu' })
    expect(template.at(-1)).toEqual({ role: 'windowMenu' })
    expect(template.map((item) => item.label).filter(Boolean)).toEqual(['Edit', 'View'])
    expect(roles(submenu(template, 'Edit'))).toEqual(['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'])
  })

  it('offers reload only in development', () => {
    expect(roles(submenu(menuTemplate({ platform: 'darwin', dev: false }), 'View'))).not.toContain('reload')
    expect(roles(submenu(menuTemplate({ platform: 'darwin', dev: true }), 'View'))).toContain('reload')
  })

  it('win32 keeps the Edit menu for its shortcuts and has no App or Window menu', () => {
    const template = menuTemplate({ platform: 'win32', dev: false })
    expect(template.map((item) => item.label)).toEqual(['Edit', 'View'])
    expect(roles(submenu(template, 'Edit'))).toContain('paste')
  })

  it('binds neither Cmd+[ nor Cmd+], which the terminal view uses (negative)', () => {
    const all = (items: MenuItemConstructorOptions[]): MenuItemConstructorOptions[] => items.flatMap((item) => [item, ...all((Array.isArray(item.submenu) ? item.submenu : []) as MenuItemConstructorOptions[])])
    for (const platform of ['darwin', 'win32'] as const) {
      for (const item of all(menuTemplate({ platform, dev: true }))) expect(String(item.accelerator ?? '')).not.toMatch(/[[\]]/)
    }
  })
})
