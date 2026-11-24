import { describe, expect, it } from 'vitest'
import { clock, dateLine, greeting, lastTwoFolders, questionsText } from './homeView.ts'

const at = (h: number, m = 0) => new Date(2026, 9, 17, h, m)

describe('homeView', () => {
  it('greets by the hour, with the edges in the right part (AC 3)', () => {
    expect([4, 5, 11, 12, 17, 18, 23, 0].map((h) => greeting(at(h, h === 4 || h === 11 || h === 17 ? 59 : 0)))).toEqual([
      'Good evening, Juan',
      'Good morning, Juan',
      'Good morning, Juan',
      'Good afternoon, Juan',
      'Good afternoon, Juan',
      'Good evening, Juan',
      'Good evening, Juan',
      'Good evening, Juan',
    ])
  })

  it('writes the date and a 24-hour clock', () => {
    expect(dateLine(at(14))).toBe('Saturday, October 17')
    expect(clock(at(14, 5))).toBe('14:05')
    expect(clock(at(0, 0))).toBe('00:00')
  })

  it('counts questions in the singular and plural, and goes quiet at zero', () => {
    expect(questionsText(0)).toBe('Nothing needs you right now')
    expect(questionsText(1)).toBe('Claude is waiting for you in 1 session')
    expect(questionsText(2)).toBe('Claude is waiting for you in 2 sessions')
  })

  it('keeps the last two folders of a Windows or posix path', () => {
    expect(lastTwoFolders('C:\\Users\\Juan\\clients\\acme-portal')).toBe('clients\\acme-portal')
    expect(lastTwoFolders('C:/code/fresh-start/')).toBe('code\\fresh-start')
    expect(lastTwoFolders('C:\\')).toBe('C:')
  })
})
