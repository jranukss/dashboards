import { render } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'
import { Kbd } from './Kbd'

test('T03.02 Kbd renders a kbd element in mono', async () => {
  const { container } = render(
    <p>
      Press <Kbd>Ctrl K</Kbd>
    </p>,
  )
  const kbd = container.querySelector('kbd')!
  expect(kbd).toHaveTextContent('Ctrl K')
  expect(kbd).toHaveClass('cc-kbd', 'mono-sm')
  expect(await axe(container)).toHaveNoViolations()
})
