import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { checkNode, loadConfig, requireNode } from './config.ts'

const appRoot = path.resolve('/apps/command-center')

describe('checkNode', () => {
  it('checkNode rejects 22.11.0', () => {
    expect(checkNode('22.11.0')).toBe('Command Center needs Node 22.12 or newer; this is Node 22.11.0. Install it from nodejs.org.')
    const exit = vi.fn() as unknown as (code: number) => never
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    requireNode('22.11.0', exit)
    expect(exit).toHaveBeenCalledWith(1)
    expect(error).toHaveBeenCalledWith(checkNode('22.11.0'))
    error.mockRestore()
  })

  it.each(['22.12.0', '22.18.1', '23.0.0', '24.13.3'])('accepts %s', (version) => {
    expect(checkNode(version)).toBeUndefined()
    const exit = vi.fn() as unknown as (code: number) => never
    requireNode(version, exit)
    expect(exit).not.toHaveBeenCalled()
  })

  it.each(['21.99.0', '22.0.0', '20.11.1'])('rejects %s', (version) => {
    expect(checkNode(version)).toContain(`this is Node ${version}`)
  })
})

describe('loadConfig', () => {
  it('CC_DATA and CC_PORT', () => {
    const env: NodeJS.ProcessEnv = { CC_DATA: path.resolve('/tmp/cc-data'), CC_PORT: '5291' }
    const config = loadConfig(appRoot, env)
    expect(config).toEqual({ appRoot, dataDir: path.resolve('/tmp/cc-data'), port: 5291 })
    // Read once: later changes to the environment do not reach a loaded config.
    env.CC_DATA = path.resolve('/elsewhere')
    env.CC_PORT = '5299'
    expect(config.dataDir).toBe(path.resolve('/tmp/cc-data'))
    expect(config.port).toBe(5291)
    expect(Object.isFrozen(config)).toBe(true)
  })

  it('defaults to <app>/data and port 5280', () => {
    expect(loadConfig(appRoot, {})).toEqual({ appRoot, dataDir: path.join(appRoot, 'data'), port: 5280 })
  })

  it('CC_PORT unset or empty is 5280; a valid value is used', () => {
    expect(loadConfig(appRoot, { CC_PORT: '' }).port).toBe(5280)
    expect(loadConfig(appRoot, { CC_PORT: '5293' }).port).toBe(5293)
    expect(loadConfig(appRoot, { CC_PORT: '65535' }).port).toBe(65535)
  })

  it('rejects CC_PORT that is not a whole number from 1 to 65535', () => {
    for (const value of ['abc', '0', '70000', '5293.5', '-1', ' 5293', '1e3']) {
      expect(() => loadConfig(appRoot, { CC_PORT: value })).toThrow(`CC_PORT must be a whole number from 1 to 65535; it is "${value}".`)
    }
  })

  it('resolves a relative CC_DATA to a full path', () => {
    expect(loadConfig(appRoot, { CC_DATA: 'rel/data' }).dataDir).toBe(path.resolve('rel/data'))
  })
})
