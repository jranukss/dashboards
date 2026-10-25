import { render } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'
import { StatTile } from './StatTile'

/** What a screen reader reads: the text outside every aria-hidden subtree. */
function spoken(el: Element): string {
  if (el.getAttribute('aria-hidden') === 'true') return ''
  return Array.from(el.childNodes).map((n) => (n.nodeType === 3 ? n.textContent : spoken(n as Element))).join('')
}

test('T03.05 StatTile count 2 with srLabel is read "Done in the last 7 days, 2"; the leading zero is not read (AC 5)', async () => {
  const { container } = render(<StatTile status="done" count={2} label="Done · 7 days" srLabel="Done in the last 7 days" />)
  expect(spoken(container.firstElementChild!)).toBe('Done in the last 7 days, 2')
  expect(container.querySelector('.cc-stat__value')).toHaveTextContent('02')
  expect(container.querySelector('.cc-stat__value')).toHaveAttribute('aria-hidden', 'true')
  expect(container.querySelector('.cc-stat__rail')).toHaveAttribute('aria-hidden', 'true')
  expect(await axe(container)).toHaveNoViolations()
})

test('T03.05 StatTile without srLabel reads the label, and the label defaults to the status word', () => {
  const { container } = render(<StatTile status="waiting" count={1} />)
  expect(spoken(container.firstElementChild!)).toBe('Waiting for you, 1')
  expect(container.querySelector('.cc-stat__label')).toHaveTextContent('Waiting for you')
})

test('T03.05 StatTile shows 100 or more in full', () => {
  const { container } = render(<StatTile status="progress" count={128} />)
  expect(container.querySelector('.cc-stat__value')).toHaveTextContent('128')
  expect(spoken(container.firstElementChild!)).toBe('In progress, 128')
})

test('T03.05 StatTile zero is dimmed with a faded rail and has no live dot even when Waiting', () => {
  const { container } = render(<StatTile status="waiting" count={0} />)
  expect(container.querySelector('.cc-stat__value')).toHaveClass('cc-stat__value--zero')
  expect(container.querySelector('.cc-stat__rail')).toHaveStyle({ opacity: '0.25' })
  expect(container.querySelector('.cc-live')).toBeNull()
  expect(spoken(container.firstElementChild!)).toBe('Waiting for you, 0')
})

test('T03.05 StatTile Waiting above zero shows the live dot, and it pulses only when asked', () => {
  const steady = render(<StatTile status="waiting" count={1} />)
  expect(steady.container.querySelector('.cc-live--waiting')).not.toHaveClass('cc-live--pulse')
  steady.unmount()
  const pulsing = render(<StatTile status="waiting" count={1} pulse />)
  expect(pulsing.container.querySelector('.cc-live--waiting')).toHaveClass('cc-live--pulse')
})

test('T03.05 StatTile loading is a busy skeleton, never 00 (negative)', async () => {
  const { container } = render(<StatTile status="review" count={0} loading />)
  expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
  expect(container.querySelector('.cc-skel')).not.toBeNull()
  expect(container.textContent).not.toMatch(/00/)
  expect(container.querySelector('.cc-stat__value')).toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})
