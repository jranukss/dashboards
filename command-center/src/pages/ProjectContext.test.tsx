import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Project } from '../../shared/model.ts'
import { useInAppLinks } from '../app/inAppLinks.ts'
import { toastStore } from '../features/toasts/useToast.ts'
import { ProjectContext } from './ProjectContext.tsx'

const playground: Project = { id: 'p-1', name: 'Playground', color: 'cobalt', folder: 'C:\\work\\playground', createdAt: 1, rev: 1 }
vi.mock('../data/cache.ts', () => ({
  useLoaded: () => true,
  useProject: (id: string) => (id === 'p-1' ? playground : id === 'p-2' ? { ...playground, id: 'p-2', name: 'Other' } : id === 'p-3' ? { ...playground, id: 'p-3', name: 'Old Site', closedAt: Date.UTC(2026, 9, 10, 12) } : undefined),
  useLane: () => [],
  useOpenCounts: () => ({ byProject: { 'p-1': 3 }, general: 0 }),
  useConnection: () => 'connected',
  useSessions: () => [],
}))

let file: { exists: boolean; text?: string; eol?: string; mtime?: number }
let folderMissing: boolean
let puts: unknown[]

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

beforeEach(() => {
  file = { exists: true, text: 'one\n', eol: 'lf', mtime: 10 }
  folderMissing = false
  puts = []
  toastStore.reset()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        puts.push(JSON.parse(String(init.body)))
        file = { exists: true, text: JSON.parse(String(init.body)).text, eol: 'lf', mtime: 20 }
        return json({ ok: true, mtime: 20 })
      }
      return json({ folderMissing, ...file })
    }),
  )
})
afterEach(() => vi.unstubAllGlobals())

function Where() {
  const { pathname, hash } = useLocation()
  return <p data-testid="where">{pathname + hash}</p>
}

/** The part of AppLayout that turns a page's plain links into router navigation. */
function Layout() {
  const onPageClick = useInAppLinks()
  return (
    <div onClick={onPageClick}>
      <Outlet />
      <Where />
    </div>
  )
}

let router: ReturnType<typeof createMemoryRouter>

function open(path = '/projects/p-1/context', history = [path]) {
  router = createMemoryRouter(
    [
      {
        element: <Layout />,
        children: [
          { path: 'projects/:id/context', element: <ProjectContext /> },
          { path: 'projects/:id', element: <p>The board</p> },
        ],
      },
    ],
    { initialEntries: history, initialIndex: history.length - 1 },
  )
  render(<RouterProvider router={router} />)
  return userEvent.setup()
}

const editor = () => screen.findByRole('textbox', { name: 'CLAUDE.md' })
const boardTab = () => within(screen.getByRole('navigation', { name: 'Project sections' })).getByRole('link', { name: /^Board/ })
const where = () => screen.getByTestId('where').textContent

/** A click on a link as the AppLayout would see it: the router handles it unless the guard stops it first. */
const clickLink = (link: HTMLElement) => fireEvent.click(link)

describe('T05.07 archived ProjectContext', () => {
  it('T05.07 shows CLAUDE.md as text and only Open folder and Copy path, with the Unarchive line (read-only)', async () => {
    open('/projects/p-3/context')
    const text = await screen.findByText('one')
    expect(text.tagName).toBe('PRE')
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('button', { name: /^(Save|Discard|Change folder|Archive project|Delete project)$/ })).toBeNull()
    expect(within(screen.getByRole('region', { name: 'Folder' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Open folder', 'Copy path'])
    expect(within(screen.getByRole('region', { name: 'Project' })).getAllByRole('term').map((t) => t.textContent)).toEqual(['Name', 'Color', 'Start Claude in Auto mode'])
    expect(screen.getByText("Archive and delete aren't offered here. Unarchive the project first.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Unarchive project' })).toBeInTheDocument()
  })
})

describe('T05.05 ProjectContext', () => {
  it('shows the project header, the Context tab as current, the CLAUDE.md card and the other-files card', async () => {
    open()
    expect(await screen.findByRole('heading', { level: 1, name: 'Playground' })).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Project sections' })).getByRole('link', { name: 'Context' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('region', { name: 'CLAUDE.md' })).toHaveAttribute('id', 'claude-md')
    expect(screen.getByRole('heading', { name: 'Other files Claude reads here' })).toBeInTheDocument()
    await editor()
    // The header's tag points at the card on this page.
    expect(await screen.findByRole('link', { name: 'CLAUDE.md, open in Context' })).toHaveAttribute('href', '#claude-md')
  })

  it('unsaved changes and a click on the Board tab ask first; Keep editing stays, with the text and focus back on the tab (AC 4)', async () => {
    const user = open()
    await user.type(await editor(), 'more')
    boardTab().focus()
    clickLink(boardTab())
    const dialog = await screen.findByRole('alertdialog', { name: 'Discard changes to CLAUDE.md?' })
    expect(where()).toBe('/projects/p-1/context')
    await user.click(within(dialog).getByRole('button', { name: 'Keep editing' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(where()).toBe('/projects/p-1/context')
    expect(screen.getByRole('textbox', { name: 'CLAUDE.md' })).toHaveValue('one\nmore')
    expect(boardTab()).toHaveFocus()
  })

  it('Discard leaves for the page that was asked for and writes nothing (AC 4)', async () => {
    const user = open()
    await user.type(await editor(), 'more')
    clickLink(boardTab())
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Discard' }))
    expect(await screen.findByText('The board')).toBeInTheDocument()
    expect(where()).toBe('/projects/p-1')
    expect(puts).toEqual([])
  })

  it('T05.10 Back from unsaved changes asks first; Keep editing stays with the text, Discard goes back (AC 1)', async () => {
    const user = open('/projects/p-1/context', ['/projects/p-1', '/projects/p-1/context'])
    await user.type(await editor(), 'more')
    await act(() => router.navigate(-1))
    const dialog = await screen.findByRole('alertdialog', { name: 'Discard changes to CLAUDE.md?' })
    expect(where()).toBe('/projects/p-1/context')
    await user.click(within(dialog).getByRole('button', { name: 'Keep editing' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(where()).toBe('/projects/p-1/context')
    expect(screen.getByRole('textbox', { name: 'CLAUDE.md' })).toHaveValue('one\nmore')
    await act(() => router.navigate(-1))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Discard' }))
    expect(await screen.findByText('The board')).toBeInTheDocument()
    expect(where()).toBe('/projects/p-1')
    expect(puts).toEqual([])
  })

  it('T05.10 a navigation by code asks first too, once (AC 2, AC 3)', async () => {
    const user = open()
    await user.type(await editor(), 'more')
    await act(() => router.navigate('/projects/p-2'))
    expect(await screen.findAllByRole('alertdialog')).toHaveLength(1)
    expect(where()).toBe('/projects/p-1/context')
    await user.click(screen.getByRole('button', { name: 'Keep editing' }))
    expect(screen.getByRole('textbox', { name: 'CLAUDE.md' })).toHaveValue('one\nmore')
  })

  it('T05.10 after Discard to the Context of another project, leaving again with new edits asks again (CR05.10-01)', async () => {
    const user = open()
    await user.type(await editor(), 'more')
    await act(() => router.navigate('/projects/p-2/context'))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Discard' }))
    await waitFor(() => expect(where()).toBe('/projects/p-2/context'))
    await user.type(await editor(), 'again')
    await act(() => router.navigate('/projects/p-1'))
    expect(await screen.findByRole('alertdialog', { name: 'Discard changes to CLAUDE.md?' })).toBeInTheDocument()
    expect(where()).toBe('/projects/p-2/context')
    expect(puts).toEqual([])
  })

  it('T05.10 Back with nothing unsaved goes straight through (AC 4, negative)', async () => {
    open('/projects/p-1/context', ['/projects/p-1', '/projects/p-1/context'])
    await editor()
    await act(() => router.navigate(-1))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(await screen.findByText('The board')).toBeInTheDocument()
  })

  it('a Board tab click with nothing unsaved goes straight through (negative)', async () => {
    open()
    await editor()
    clickLink(boardTab())
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(await screen.findByText('The board')).toBeInTheDocument()
    expect(where()).toBe('/projects/p-1')
  })

  it('saved changes are not guarded any more (negative)', async () => {
    const user = open()
    await user.type(await editor(), 'more')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(puts).toHaveLength(1))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled())
    clickLink(boardTab())
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(await screen.findByText('The board')).toBeInTheDocument()
  })

  it('a change of hash on this same page (the CLAUDE.md tag, #claude-md) does not ask (negative)', async () => {
    const user = open()
    await user.type(await editor(), 'more')
    await act(() => router.navigate('/projects/p-1/context#claude-md'))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(where()).toBe('/projects/p-1/context#claude-md')
  })

  it('a reload or closing the tab is warned about while there are unsaved changes only', async () => {
    const user = open()
    const box = await editor()
    const before = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(before)
    expect(before.defaultPrevented).toBe(false)
    await user.type(box, 'more')
    const during = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(during)
    expect(during.defaultPrevented).toBe(true)
  })

  it('T05.12 a just-created CLAUDE.md asks before leaving by link and by Back (AC 1, AC 3, AC 5, AC 6)', async () => {
    file = { exists: false }
    const user = open('/projects/p-1/context', ['/projects/p-1', '/projects/p-1/context'])
    await screen.findByRole('button', { name: 'Create CLAUDE.md' })
    const never = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(never)
    expect(never.defaultPrevented).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Create CLAUDE.md' }))
    const box = await editor()
    const template = (box as HTMLTextAreaElement).value
    const unload = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(unload)
    expect(unload.defaultPrevented).toBe(true)
    clickLink(boardTab())
    const dialog = await screen.findByRole('alertdialog', { name: 'Discard changes to CLAUDE.md?' })
    expect(where()).toBe('/projects/p-1/context')
    await user.click(within(dialog).getByRole('button', { name: 'Keep editing' }))
    expect(screen.getByRole('textbox', { name: 'CLAUDE.md' })).toHaveValue(template)
    await act(() => router.navigate(-1))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Discard' }))
    expect(await screen.findByText('The board')).toBeInTheDocument()
    expect(puts).toEqual([])
  })

  it('T05.12 a saved new CLAUDE.md leaves without a question (AC 5, negative)', async () => {
    file = { exists: false }
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Create CLAUDE.md' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(puts).toHaveLength(1))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled())
    clickLink(boardTab())
    expect(await screen.findByText('The board')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('T05.12 card Discard while creating asks nothing and focuses Create CLAUDE.md (AC 4)', async () => {
    file = { exists: false }
    const user = open()
    await user.click(await screen.findByRole('button', { name: 'Create CLAUDE.md' }))
    await user.click(await screen.findByRole('button', { name: 'Discard' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(await screen.findByRole('button', { name: 'Create CLAUDE.md' })).toHaveFocus()
    clickLink(boardTab())
    expect(await screen.findByText('The board')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('the header link updates after the first save without a reload or a window focus (AC 8)', async () => {
    file = { exists: false }
    const user = open()
    expect(await screen.findByRole('link', { name: 'Create CLAUDE.md' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create CLAUDE.md' }))
    await editor()
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('link', { name: 'CLAUDE.md, open in Context' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Create CLAUDE.md' })).toBeNull()
  })

  it('a missing folder shows no Create CLAUDE.md tag or link in the header (BUG-040, negative)', async () => {
    file = { exists: false }
    folderMissing = true
    open()
    await waitFor(() => expect(screen.getByRole('region', { name: 'CLAUDE.md' })).toHaveTextContent("folder isn't on this machine"))
    expect(screen.queryByRole('link', { name: 'Create CLAUDE.md' })).toBeNull()
    expect(screen.queryByRole('link', { name: /CLAUDE.md/ })).toBeNull()
  })

  it('an unknown project shows the not-found page, not an editor (negative)', async () => {
    open('/projects/nope/context')
    expect(await screen.findByRole('heading', { level: 1, name: 'Project not found' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).toBeNull()
  })
})
