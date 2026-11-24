import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

interface BuilderConfig {
  appId: string
  productName: string
  directories: { output: string }
  files: string[]
  asarUnpack: string[]
  extraResources: { from: string; to: string }[]
  npmRebuild: boolean
  win: { target: string }
  nsis: Record<string, unknown>
}

const config = createRequire(import.meta.url)('./electron-builder.config.cjs') as BuilderConfig

describe('T14.07 electron-builder config', () => {
  it('names the app and builds into release/', () => {
    expect(config.appId).toBe('local.commandcenter.app')
    expect(config.productName).toBe('Command Center')
    expect(config.directories.output).toBe('release')
    expect(config.npmRebuild).toBe(false)
  })

  it('files and asarUnpack patterns exclude tests, orca, data and SDK platform packages', () => {
    expect(config.files).toContain('out/**')
    expect(config.files).toContain('!node_modules/@anthropic-ai/claude-agent-sdk-*/**')
    // Only built output and dependencies are listed: no source folder that would pull tests, orca or data in.
    for (const pattern of config.files.filter((p) => !p.startsWith('!'))) {
      expect(pattern).toMatch(/^(out\/\*\*|package\.json|node_modules\/\*\*)$/)
    }
    for (const folder of ['tests', 'orca', 'data']) {
      expect(config.files.some((p) => !p.startsWith('!') && p.startsWith(`${folder}/`))).toBe(false)
    }
    expect(config.asarUnpack).toEqual(['**/node_modules/node-pty/**'])
  })

  it('extraResources ships build/tray as resources/tray', () => {
    expect(config.extraResources).toEqual([{ from: 'build/tray', to: 'tray' }])
  })

  it('builds an unsigned per-user NSIS installer', () => {
    expect(config.win.target).toBe('nsis')
    expect(config.nsis).toEqual({ oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true, createDesktopShortcut: true, include: 'build/installer.nsh' })
    expect(JSON.stringify(config)).not.toMatch(/sign/i)
  })
})

describe('T20.03 NSIS include (AC 6, AC 7)', () => {
  const script = readFileSync(path.join(import.meta.dirname, 'installer.nsh'), 'utf8')
  const macro = (name: string) => script.split(`!macro ${name}`)[1]?.split('!macroend')[0] ?? ''

  it('the include is the file the config names', () => {
    expect(config.nsis.include).toBe('build/installer.nsh')
  })

  it.each(['customInit', 'customUnInit'])('%s runs --stop-helper from the installed exe when it is there, before any file is touched', (name) => {
    const body = macro(name)
    expect(body).toContain('IfFileExists "$INSTDIR\\${APP_EXECUTABLE_FILENAME}"')
    expect(body).toContain("ExecWait '\"$INSTDIR\\${APP_EXECUTABLE_FILENAME}\" --stop-helper'")
  })

  it('never deletes the data folder or the roaming profile (negative: the uninstaller keeps the data)', () => {
    expect(script).not.toMatch(/RMDir|Delete|APPDATA/i)
  })
})
