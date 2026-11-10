import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Command } from '../../../shared/commands.ts'
import type { HooksRecord } from '../../../shared/model.ts'
import { HooksNotice } from './HooksNotice.tsx'
import { noticeFor, sinceText } from './hooksText.ts'

let meta: { hooks?: HooksRecord; hooksNoticeClosed?: boolean }
const sent: Command[] = []

vi.mock('../../data/cache.ts', () => ({ useFields: () => ({ meta }) }))
vi.mock('../../data/commands.ts', () => ({
  send: vi.fn(async (command: Command) => {
    sent.push(command)
    return { kind: 'ok', result: { changed: [] } }
  }),
}))

beforeEach(() => {
  sent.length = 0
  meta = { hooks: { state: 'installed', at: 1, path: 'C:/c/settings.json' } }
})

describe('HooksNotice', () => {
  it('T12.05 first run shows the neutral notice with Open Settings and Close; Close is remembered', async () => {
    render(<HooksNotice />)
    const banner = screen.getByRole('status')
    expect(banner).toHaveTextContent('Command Center added its hooks to Claude Code. Tasks now update the moment Claude starts, stops or asks. Your own hooks were not changed.')
    expect(screen.getByRole('link', { name: 'Open Settings' })).toHaveAttribute('href', '/settings#claude')
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(sent).toEqual([{ type: 'meta.closeHooksNotice', payload: {} }])
  })

  it.each([
    ['neutral', { state: 'installed', at: 1 } as HooksRecord],
    ['warning', { state: 'failed', at: 1, reason: "settings file isn't valid JSON" } as HooksRecord],
  ])('T12.05 Enter on Close in the %s notice moves focus to the page, not to the body (QA12.05-01)', async (_tone, hooks) => {
    meta = { hooks }
    const user = userEvent.setup()
    render(
      <main id="cc-main" tabIndex={-1}>
        <HooksNotice />
      </main>,
    )
    screen.getByRole('button', { name: 'Close' }).focus()
    await user.keyboard('{Enter}')
    expect(sent).toEqual([{ type: 'meta.closeHooksNotice', payload: {} }])
    expect(document.getElementById('cc-main')).toHaveFocus()
  })

  it.each([
    ['invalid JSON', "settings file isn't valid JSON"],
    ['the wrong shape', "settings file isn't in the format Claude Code uses"],
  ])('T12.05 a failed install on %s shows the warning with the same reason', (_what, reason) => {
    meta = { hooks: { state: 'failed', at: 1, reason } }
    render(<HooksNotice />)
    expect(screen.getByRole('alert')).toHaveTextContent(`Couldn't add hooks to Claude Code: its ${reason}. Tasks update every 3 seconds instead.`)
    expect(screen.getByRole('link', { name: 'Open Settings' })).toBeInTheDocument()
  })

  it('T12.05 no notice once closed, when Juan removed the hooks, with no record yet, or with no Claude home (negative)', () => {
    const cases: Parameters<typeof noticeFor>[] = [
      [{ state: 'installed', at: 1 }, true],
      [{ state: 'failed', at: 1, reason: 'x' }, true],
      [{ state: 'removed', at: 1 }, false],
      [undefined, false],
      [{ state: 'failed', at: 1, reason: 'Claude CLI home not found' }, false],
    ]
    for (const args of cases) expect(noticeFor(...args)).toBeUndefined()
    meta = { hooks: { state: 'installed', at: 1 }, hooksNoticeClosed: true }
    const { container } = render(<HooksNotice />)
    expect(container).toBeEmptyDOMElement()
  })

  it('T12.05 since shows the clock for today and the day for an earlier one', () => {
    const now = new Date(2026, 10, 9, 18, 0).getTime()
    expect(sinceText(new Date(2026, 10, 9, 9, 5).getTime(), now)).toBe('09:05')
    expect(sinceText(new Date(2026, 10, 7, 9, 5).getTime(), now)).toBe('7 Nov 09:05')
  })
})
