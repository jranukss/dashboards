import { describe, expect, test, vi } from 'vitest'
import type { MenuItem } from '../../ds/molecules/Menu'
import { headerMenuItems, type HeaderMenuState } from './headerMenu'

const labels = (items: MenuItem[]) => items.map((i) => ('label' in i ? i.label : ''))
const handlers = () => ({ onStop: vi.fn(), onOpenFolder: vi.fn(), onClose: vi.fn() })

describe('T16.02 headerMenuItems: Stop only for working; Open folder and Close in every state', () => {
  test.each<[HeaderMenuState, string[]]>([
    ['working', ['Stop', 'Open folder', 'Close']],
    ['idle', ['Open folder', 'Close']],
    ['waiting', ['Open folder', 'Close']],
    ['stopped', ['Open folder', 'Close']],
    ['error', ['Open folder', 'Close']],
    ['archived', ['Open folder', 'Close']],
  ])('%s lists %j', (state, expected) => {
    expect(labels(headerMenuItems(state, handlers()))).toEqual(expected)
  })

  test('Stop calls onStop, Close calls onClose and neither calls the other (negative)', () => {
    const h = handlers()
    const items = headerMenuItems('working', h)
    const pick = (label: string) => items.find((i) => 'label' in i && i.label === label)
    ;(pick('Close') as { onSelect: () => void }).onSelect()
    expect(h.onClose).toHaveBeenCalledTimes(1)
    expect(h.onStop).not.toHaveBeenCalled()
    ;(pick('Stop') as { onSelect: () => void }).onSelect()
    expect(h.onStop).toHaveBeenCalledTimes(1)
    expect(h.onClose).toHaveBeenCalledTimes(1)
  })
})

describe('T16.13 Delete session', () => {
  test('is listed last, apart and as a danger, only when the page can delete (negative: not without onDelete)', () => {
    const onDelete = vi.fn()
    const items = headerMenuItems('idle', { ...handlers(), onDelete })
    expect(items.map((i) => ('label' in i ? i.label : '---'))).toEqual(['Open folder', 'Close', '---', 'Delete session'])
    const last = items.at(-1) as { danger?: boolean; onSelect: () => void }
    expect(last.danger).toBe(true)
    last.onSelect()
    expect(onDelete).toHaveBeenCalledTimes(1)
    expect(labels(headerMenuItems('working', handlers()))).not.toContain('Delete session')
  })
})
