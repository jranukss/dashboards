import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { projectColors } from '../model'
import { Swatch } from './Swatch'

const inGroup = (ui: ReactNode) => <div role="radiogroup" aria-label="Color">{ui}</div>

test.each(projectColors)('T03.03 Swatch %s is a radio named by its colour, filled with its token', async (color) => {
  const { container } = render(inGroup(<Swatch color={color} />))
  const name = color.charAt(0).toUpperCase() + color.slice(1)
  const radio = screen.getByRole('radio', { name })
  expect(radio).toHaveAttribute('type', 'button')
  expect(radio).toHaveAttribute('title', name)
  expect(radio).toHaveAttribute('aria-checked', 'false')
  expect(radio).toHaveClass('cc-swatch', 'cc-focus')
  expect(radio.style.background).toBe(`var(--project-${color})`)
  expect(radio.querySelector('svg')).toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.03 the selected Swatch is checked and shows a check, not colour alone (the ring is checked in ds-gallery.spec)', async () => {
  const { container } = render(inGroup(<><Swatch color="teal" selected /><Swatch color="rose" /></>))
  const teal = screen.getByRole('radio', { name: 'Teal' })
  const rose = screen.getByRole('radio', { name: 'Rose' })
  expect(teal).toHaveAttribute('aria-checked', 'true')
  expect(teal).toBeChecked()
  expect(rose).not.toBeChecked()
  const check = teal.querySelector('svg')!
  expect(check).toHaveAttribute('aria-hidden', 'true')
  expect(check).toHaveAttribute('width', '16')
  expect(check).toHaveAttribute('stroke-width', '2.5')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.03 a Swatch label replaces the colour name', () => {
  render(inGroup(<Swatch color="var(--status-done)" label="Done green" />))
  const radio = screen.getByRole('radio', { name: 'Done green' })
  expect(radio.style.background).toBe('var(--status-done)')
})

test('T03.03 Click and Space select a Swatch; the group gets its keys and sets the Tab stop', async () => {
  const onClick = vi.fn()
  const onKeyDown = vi.fn()
  render(inGroup(<><Swatch color="cobalt" selected tabIndex={0} /><Swatch color="green" tabIndex={-1} onClick={onClick} onKeyDown={onKeyDown} /></>))
  const green = screen.getByRole('radio', { name: 'Green' })
  expect(green).toHaveAttribute('tabindex', '-1')
  await userEvent.click(green)
  expect(onClick).toHaveBeenCalledTimes(1)
  await userEvent.keyboard(' ')
  expect(onClick).toHaveBeenCalledTimes(2)
  await userEvent.keyboard('{ArrowRight}')
  expect(onKeyDown).toHaveBeenCalledWith(expect.objectContaining({ key: 'ArrowRight' }))
})

test('T03.03 a disabled Swatch (archived) cannot be chosen (negative)', async () => {
  const onClick = vi.fn()
  render(inGroup(<Swatch color="amber" disabled onClick={onClick} />))
  const radio = screen.getByRole('radio', { name: 'Amber' })
  expect(radio).toBeDisabled()
  await userEvent.click(radio)
  expect(onClick).not.toHaveBeenCalled()
})

test('TR-019 Swatch title changes only the hover text; the accessible name stays the colour', () => {
  render(inGroup(<Swatch color="cobalt" title="Can't save right now" disabled />))
  const radio = screen.getByRole('radio', { name: 'Cobalt' })
  expect(radio).toHaveAttribute('title', "Can't save right now")
  expect(radio).toHaveAttribute('aria-label', 'Cobalt')
})
