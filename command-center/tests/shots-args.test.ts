import { expect, test } from 'vitest'
import { parseShotsArgs } from './shots-args.ts'

test('reads the route and flags', () => {
  expect(parseShotsArgs(['/', '--dark', '--narrow'], {})).toEqual({ route: '/', dark: true, narrow: true, slug: 'root-dark-narrow' })
  expect(parseShotsArgs(['/__ds'], {})).toEqual({ route: '/__ds', dark: false, narrow: false, slug: '__ds' })
  expect(parseShotsArgs(['/some/route?x=1', '--narrow'], {}).slug).toBe('some-route-x-1-narrow')
})

test('defaults to / and accepts a route without its leading slash', () => {
  expect(parseShotsArgs([], {}).route).toBe('/')
  expect(parseShotsArgs(['__ds', '--dark'], {})).toMatchObject({ route: '/__ds', slug: '__ds-dark' })
})

test('takes the flags npm kept for itself when PowerShell dropped the --', () => {
  const env = { npm_config_dark: 'true', npm_config_narrow: 'true' }
  expect(parseShotsArgs(['/'], env)).toMatchObject({ dark: true, narrow: true, slug: 'root-dark-narrow' })
})

test('refuses a route that is a file path (Git Bash rewrites / to its install folder)', () => {
  expect(() => parseShotsArgs(['C:/Program Files/Git/', '--dark'], {})).toThrow(/MSYS_NO_PATHCONV=1/)
  expect(() => parseShotsArgs(['C:/Program Files/Git/__ds'], {})).toThrow(/file path/)
  expect(() => parseShotsArgs(['\\__ds'], {})).toThrow(/file path/)
})

test('refuses unknown flags and a second route', () => {
  expect(() => parseShotsArgs(['/', '--drak'], {})).toThrow(/--drak/)
  expect(() => parseShotsArgs(['/', '/other'], {})).toThrow(/one route/)
})
