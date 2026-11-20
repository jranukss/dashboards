import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { expect, test, vi } from 'vitest'
import { Button } from '../atoms/Button'
import { StartupNotice } from './StartupNotice'

const logPath = 'C:/Users/Me/AppData/Roaming/Command Center/logs/host.log'

function notice(extra: { loading?: boolean; onTry?: () => void; onCopy?: () => void } = {}) {
  return (
    <StartupNotice
      title="Command Center couldn't start its background helper"
      logPath={logPath}
      onCopyPath={extra.onCopy}
      actions={
        <>
          <Button variant="primary" icon="refresh" loading={extra.loading} onClick={extra.onTry}>Try again</Button>
          <Button variant="secondary" icon="copy" onClick={extra.onCopy}>Copy log path</Button>
        </>
      }
    >
      The port is in use. Details are in {logPath}.
    </StartupNotice>
  )
}

test('T16.11 the notice is a main landmark with one h1, the reason as text and the log path as text', async () => {
  const { container } = render(notice())
  expect(screen.getByRole('main').tagName).toBe('MAIN')
  expect(screen.getAllByRole('heading')).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 1, name: "Command Center couldn't start its background helper" })).toBeInTheDocument()
  expect(screen.getByText(/The port is in use\./)).toBeInTheDocument()
  expect(container.querySelector('.cc-notice__path')).toHaveTextContent(logPath)
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.11 Try again receives focus on mount and Enter retries', async () => {
  const user = userEvent.setup()
  const onTry = vi.fn()
  render(notice({ onTry }))
  expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(onTry).toHaveBeenCalledOnce()
})

test('T16.11 a busy Try again keeps focus, says it is busy and ignores clicks', async () => {
  const user = userEvent.setup()
  const onTry = vi.fn()
  const { container } = render(notice({ loading: true, onTry }))
  const retry = screen.getByRole('button', { name: 'Try again' })
  expect(retry).toHaveFocus()
  expect(retry).toHaveAttribute('aria-busy', 'true')
  await user.click(retry)
  expect(onTry).not.toHaveBeenCalled()
  expect(await axe(container)).toHaveNoViolations()
})

test('T16.11 Copy log path and Copy path call onCopy', async () => {
  const user = userEvent.setup()
  const onCopy = vi.fn()
  render(notice({ onCopy }))
  await user.click(screen.getByRole('button', { name: 'Copy log path' }))
  await user.click(screen.getByRole('button', { name: 'Copy path' }))
  expect(onCopy).toHaveBeenCalledTimes(2)
})

test('T16.11 a long reason is a focusable region and the path row is omitted without a log path', async () => {
  const { container } = render(<StartupNotice title="The background helper keeps stopping" reason={'error line\n'.repeat(60)} />)
  expect(screen.getByRole('region', { name: 'Reason; use arrow keys to scroll' })).toHaveAttribute('tabindex', '0')
  expect(container.querySelector('.cc-notice__log')).toBeNull()
  expect(container.querySelector('.cc-notice__actions')).toBeNull()
  expect(await axe(container)).toHaveNoViolations()
})
