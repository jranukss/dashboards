import { render, screen } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { expect, test } from 'vitest'
import { Prose } from './Prose'

test('T16.01 Prose wraps real headings, lists and links under the cc-prose class', async () => {
  const { container } = render(
    <Prose className="x">
      <h2>Plan</h2>
      <ul>
        <li>One</li>
      </ul>
      <p>
        See <a href="https://example.com">the docs</a> and <code>npm test</code>.
      </p>
    </Prose>,
  )
  expect(container.firstElementChild).toHaveClass('cc-prose', 'small', 'x')
  expect(screen.getByRole('heading', { name: 'Plan' })).toBeInTheDocument()
  expect(screen.getByRole('list')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'the docs' })).toBeInTheDocument()
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.01 a table in a named focusable region is found by that name', async () => {
  const { container } = render(
    <Prose>
      <div tabIndex={0} role="region" aria-label="Table; use arrow keys to scroll">
        <table>
          <thead>
            <tr>
              <th>A</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>1</td>
            </tr>
          </tbody>
        </table>
      </div>
    </Prose>,
  )
  expect(screen.getByRole('region', { name: 'Table; use arrow keys to scroll' })).toHaveAttribute('tabindex', '0')
  expect(screen.getByRole('table')).toBeInTheDocument()
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.01 a 300-character word renders whole inside the wrapper that wraps it', () => {
  const word = 'x'.repeat(300)
  const { container } = render(
    <Prose>
      <p>{word}</p>
    </Prose>,
  )
  expect(container.querySelector('p')).toHaveTextContent(word)
  expect(container.firstElementChild).toHaveClass('cc-prose')
})
