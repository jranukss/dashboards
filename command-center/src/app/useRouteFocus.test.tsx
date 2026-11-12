import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router'
import { describe, expect, it } from 'vitest'
import { useRouteFocus } from './useRouteFocus.ts'

function Page() {
  useRouteFocus()
  const navigate = useNavigate()
  return (
    <main id="cc-main" tabIndex={-1}>
      <button type="button">Stays</button>
      {['/b', '/a?task=t-1'].map((to) => (
        <button key={to} type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => navigate(to)}>
          Go {to}
        </button>
      ))}
    </main>
  )
}

const open = () => render(<MemoryRouter initialEntries={['/a']}><Page /></MemoryRouter>)

describe('T13.02 useRouteFocus', () => {
  it('moves focus to main when a route change leaves it on the body', async () => {
    open()
    expect(document.body).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: 'Go /b' }))
    expect(screen.getByRole('main')).toHaveFocus()
  })

  it('leaves the first load alone, so Skip to content stays the first Tab stop (negative)', () => {
    open()
    expect(document.body).toHaveFocus()
  })

  it('keeps focus that is still on the page (negative)', async () => {
    open()
    screen.getByRole('button', { name: 'Stays' }).focus()
    await userEvent.click(screen.getByRole('button', { name: 'Go /b' }))
    expect(screen.getByRole('button', { name: 'Stays' })).toHaveFocus()
  })

  it('does nothing when only the query changes, as when the drawer opens (negative)', async () => {
    open()
    await userEvent.click(screen.getByRole('button', { name: 'Go /a?task=t-1' }))
    expect(document.body).toHaveFocus()
  })
})
