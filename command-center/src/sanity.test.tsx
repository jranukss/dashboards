import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'

function Counter() {
  const [count, setCount] = useState(0)
  return <button onClick={() => setCount(count + 1)}>Clicked {count} times</button>
}

test('the jsdom project renders, clicks and checks accessibility with Testing Library', async () => {
  const { container } = render(<Counter />)
  await userEvent.click(screen.getByRole('button', { name: 'Clicked 0 times' }))
  expect(screen.getByRole('button')).toHaveTextContent('Clicked 1 times')
  expect(await axe(container)).toHaveNoViolations()
})
