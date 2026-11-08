import { describe, expect, it } from 'vitest'
import { hostEnv } from '../host/paths.ts'
import { createHandlerCheck, newSessionUrl, PROMPT_LIMIT } from './deeplinks.ts'

describe('newSessionUrl', () => {
  it('encodes the prompt and the folder, so & # and non-ASCII text stay inside their values', () => {
    const { url, cut } = newSessionUrl('Fix R&D #12: café\n\nOK?', 'C:\\Work & Play\\Café')
    expect(url).toBe('claude://code/new?q=Fix%20R%26D%20%2312%3A%20caf%C3%A9%0A%0AOK%3F&folder=C%3A%5CWork%20%26%20Play%5CCaf%C3%A9')
    expect(cut).toBe(false)
  })

  it('AC 7: cuts a 20,000-character prompt to 14,000 and says so', () => {
    const { url, cut, prompt } = newSessionUrl('a'.repeat(20_000), 'C:\\p')
    expect(cut).toBe(true)
    expect(prompt).toHaveLength(PROMPT_LIMIT)
    expect(url).toBe(`claude://code/new?q=${'a'.repeat(14_000)}&folder=C%3A%5Cp`)
  })

  it('keeps a prompt of exactly 14,000 characters whole', () => {
    expect(newSessionUrl('a'.repeat(14_000), 'C:\\p').cut).toBe(false)
  })

  it('never cuts an emoji in half', () => {
    const { prompt, cut } = newSessionUrl('😀'.repeat(14_001), 'C:\\p')
    expect(cut).toBe(true)
    expect([...prompt]).toHaveLength(14_000)
    expect(prompt.endsWith('😀')).toBe(true)
  })
})

describe('handlerRegistered', () => {
  const win = hostEnv({}, 'win32')

  it('is registered when the current user has the key, without asking the machine-wide one', async () => {
    const asked: string[] = []
    const check = createHandlerCheck(() => async (key) => (asked.push(key), key.startsWith('HKCU')))
    expect(await check(win)).toBe(true)
    expect(asked).toEqual(['HKCU\\Software\\Classes\\claude'])
  })

  it('falls back to the machine-wide key, and is not registered when neither has it', async () => {
    expect(await createHandlerCheck(() => async (key) => key.startsWith('HKLM'))(win)).toBe(true)
    expect(await createHandlerCheck(() => async () => false)(win)).toBe(false)
  })

  it('asks at most once a minute', async () => {
    let time = 0
    let asks = 0
    const check = createHandlerCheck(() => async () => (asks++, false), () => time)
    await check(win)
    time = 59_000
    await check(win)
    expect(asks).toBe(2)
    time = 61_000
    await check(win)
    expect(asks).toBe(4)
  })

  it('counts as registered off Windows and while the opener log stands in for the opener', async () => {
    const never = createHandlerCheck(() => async () => false)
    expect(await never(hostEnv({}, 'linux'))).toBe(true)
    expect(await never(hostEnv({ CC_OPENER_LOG: 'C:\\x.log' }, 'win32'))).toBe(true)
  })
})
