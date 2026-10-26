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

test('refuses a protocol-relative or absolute URL route', () => {
  for (const given of ['//example.com', 'http://x.y/', '///a']) {
    expect(() => parseShotsArgs([given], {})).toThrow(`"${given}" is not a route on this app. Give a path such as /__ds.`)
  }
})

test('refuses a route that is a file path', () => {
  expect(() => parseShotsArgs(['\\__ds'], {})).toThrow(/file path/)
})

test("file-path message mentions Git Bash only for Git's install folder", () => {
  const plain = (given: string) => {
    try {
      parseShotsArgs([given, '--dark'], {})
    } catch (e) {
      return (e as Error).message
    }
    throw new Error('did not refuse')
  }
  expect(plain('C:\\x')).toBe('"C:\\x" is a file path, not a route. Routes start with / (for example /__ds).')
  expect(plain('C:/Program Files/Git/__ds')).toMatch(/Routes start with \/.*MSYS_NO_PATHCONV=1/)
  expect(plain('c:\\program files\\git\\')).toMatch(/MSYS_NO_PATHCONV=1/)
  expect(plain('C:/Users/me/Gitlab/x')).not.toMatch(/Git Bash/)
})

test('refuses unknown flags and a second route', () => {
  expect(() => parseShotsArgs(['/', '--drak'], {})).toThrow(/--drak/)
  expect(() => parseShotsArgs(['/', '/other'], {})).toThrow(/one route/)
})
