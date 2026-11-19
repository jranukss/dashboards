import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const pkg = JSON.parse(readFileSync(path.resolve(import.meta.dirname, '..', 'package.json'), 'utf8')) as {
  main: string
  scripts: Record<string, string>
  dependencies: Record<string, string>
  devDependencies: Record<string, string>
}

describe('package.json (T14.02, AC 9)', () => {
  it('electron and electron-vite are exact pins and postinstall runs electron\u2019s install.js', () => {
    expect(pkg.devDependencies.electron).toBe('45.2.3')
    expect(pkg.devDependencies['electron-vite']).toBe('6.0.0')
    expect(pkg.dependencies.electron).toBeUndefined()
    expect(pkg.scripts.postinstall).toBe('node node_modules/electron/install.js')
  })

  it('has the app scripts, and main points at the built main entry', () => {
    expect(pkg.main).toBe('out/main/index.js')
    expect(pkg.scripts['app:dev']).toBe('electron-vite dev')
    expect(pkg.scripts['app:build']).toBe('electron-vite build')
    expect(pkg.scripts.app).toBe('node scripts/app.mjs')
  })

  it('keeps the browser harness scripts', () => {
    expect(pkg.scripts.dev).toBe('vite')
    expect(pkg.scripts.e2e).toBe('playwright test')
  })
})
