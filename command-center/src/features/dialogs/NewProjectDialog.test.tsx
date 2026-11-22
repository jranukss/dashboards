import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CANNOT_SAVE_REASON } from '../../data/useCanSave.ts'
import { toastStore } from '../toasts/useToast.ts'
import { NewProjectDialog } from './NewProjectDialog.tsx'

let canSave = true
vi.mock('../../data/useCanSave.ts', async (original) => ({ ...(await original<typeof import('../../data/useCanSave.ts')>()), useCanSave: () => canSave }))

type Check = Record<string, unknown>
let checks: Record<string, Check>
let suggestions: { folder: string; name: string; lastActivityAt: number }[]
let pick: () => Promise<Response>
let calls: { url: string; method: string; body?: unknown }[]

/** What the preload gives the page inside the app (T14.05); `undefined` is the browser harness. */
const setCc = (value: unknown) => ((window as unknown as { cc?: unknown }).cc = value)
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

beforeEach(() => {
  canSave = true
  checks = {}
  suggestions = []
  pick = async () => json({ error: 'The folder picker failed.' }, 500)
  calls = []
  toastStore.reset()
  vi.stubGlobal('EventSource', class { addEventListener() {} close() {} })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : undefined
      calls.push({ url, method: init?.method ?? 'GET', body })
      if (url === '/api/folders/suggestions') return json(suggestions)
      if (url === '/api/folders/check') return json(checks[body.folder] ?? { ok: false, reason: 'missing' })
      if (url === '/api/folders/pick') return pick()
      if (url === '/api/commands') return json({ rev: 2, changed: [], projects: [{ id: 'p-new', name: body.payload.name, color: body.payload.color, folder: body.payload.folder, createdAt: 1, rev: 0 }], fields: {} })
      if (url === '/api/state') return new Promise(() => {})
      return json({ ok: true })
    }),
  )
})
afterEach(() => {
  setCc(undefined)
  vi.unstubAllGlobals()
})

const writes = () => calls.filter((c) => c.url !== '/api/folders/suggestions' && c.url !== '/api/folders/check' && c.url !== '/api/folders/pick' && c.url !== '/api/state')

function open() {
  const onClose = vi.fn()
  render(
    <MemoryRouter>
      <NewProjectDialog onClose={onClose} />
    </MemoryRouter>,
  )
  return { onClose, user: userEvent.setup() }
}

const folderField = () => screen.getByRole('textbox', { name: 'Folder' })
const nameField = () => screen.getByRole('textbox', { name: 'Name' })
const create = () => screen.getByRole('button', { name: 'Create project' })

describe('T05.03 NewProjectDialog', () => {
  it('T05.03 saving controls are disabled with the reason while the server is unreachable, and nothing is sent', async () => {
    canSave = false
    checks['C:\\work\\app'] = { ok: true, path: 'C:\\work\\app', claudeMd: false }
    const { user } = open()
    await user.type(folderField(), 'C:\\work\\app')
    expect(create()).toHaveAttribute('aria-disabled', 'true')
    expect(create()).toHaveAttribute('title', CANNOT_SAVE_REASON)
    expect(create()).toHaveAccessibleDescription(CANNOT_SAVE_REASON)
    await user.click(create())
    await user.type(folderField(), '{Enter}')
    expect(writes()).toEqual([])
  })

  it('T05.03 the Create project button works again when the server is back', async () => {
    canSave = true
    checks['C:\\work\\app'] = { ok: true, path: 'C:\\work\\app', claudeMd: false }
    const { user } = open()
    expect(create()).toBeEnabled()
    expect(create()).not.toHaveAttribute('title')
    await user.type(folderField(), 'C:\\work\\app')
    await user.click(create())
    await waitFor(() => expect(writes().map((c) => c.url)).toEqual(['/api/commands']))
  })

  it('T05.03 an empty Folder shows "Choose a folder for the project." and sends nothing (AC 12)', async () => {
    const { user } = open()
    await user.click(create())
    expect(await screen.findByText('Choose a folder for the project.')).toBeInTheDocument()
    expect(folderField()).toHaveFocus()
    expect(calls.filter((c) => c.method === 'POST')).toEqual([])
  })

  it('T05.03 Instructions show without a CLAUDE.md and are replaced by the note when the folder has one (AC 9)', async () => {
    checks['C:\\a'] = { ok: true, path: 'C:\\a', claudeMd: false }
    checks['C:\\b'] = { ok: true, path: 'C:\\b', claudeMd: true }
    const { user } = open()
    expect(screen.getByRole('textbox', { name: 'Instructions for Claude' })).toBeInTheDocument()
    await user.type(folderField(), 'C:\\a')
    await user.tab()
    expect(await screen.findByRole('textbox', { name: 'Instructions for Claude' })).toBeInTheDocument()
    await user.clear(folderField())
    await user.type(folderField(), 'C:\\b')
    await user.tab()
    expect(await screen.findByText('This folder already has a CLAUDE.md. Edit it from the Context tab.')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Instructions for Claude' })).toBeNull()
  })

  it('T05.03 a typed Name is kept when another folder is picked, and a cleared Name follows the folder again (AC 13)', async () => {
    checks['C:\\work\\one'] = { ok: true, path: 'C:\\work\\one', claudeMd: false }
    checks['C:\\work\\two'] = { ok: true, path: 'C:\\work\\two', claudeMd: false }
    const { user } = open()
    await user.type(folderField(), 'C:\\work\\one')
    await user.tab()
    await waitFor(() => expect(nameField()).toHaveValue('one'))
    await user.clear(nameField())
    await user.type(nameField(), 'Mine')
    await user.clear(folderField())
    await user.type(folderField(), 'C:\\work\\two')
    await user.tab()
    await screen.findByRole('textbox', { name: 'Instructions for Claude' })
    expect(nameField()).toHaveValue('Mine')
    await user.clear(nameField())
    await user.tab()
    await waitFor(() => expect(nameField()).toHaveValue('two'))
  })

  it('T05.03 suggestions show at most 5 as full paths, and choosing one fills Folder and Name', async () => {
    suggestions = Array.from({ length: 7 }, (_, i) => ({ folder: `C:\\Users\\Juan\\Documents\\site-${i}`, name: `site-${i}`, lastActivityAt: 100 - i }))
    checks['C:\\Users\\Juan\\Documents\\site-1'] = { ok: true, path: 'C:\\Users\\Juan\\Documents\\site-1', claudeMd: false }
    const { user } = open()
    expect(await screen.findByText('Folders Claude has worked in')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^C:\\Users\\Juan\\Documents\\site-\d$/ })).toHaveLength(5)
    await user.click(screen.getByRole('button', { name: 'C:\\Users\\Juan\\Documents\\site-1' }))
    expect(folderField()).toHaveValue('C:\\Users\\Juan\\Documents\\site-1')
    await waitFor(() => expect(nameField()).toHaveValue('site-1'))
  })

  it('T05.03 no list or heading when there are no suggestions', async () => {
    open()
    await waitFor(() => expect(calls.some((c) => c.url === '/api/folders/suggestions')).toBe(true))
    expect(screen.queryByText('Folders Claude has worked in')).toBeNull()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('T05.03 a cancelled pick changes nothing and focus is on Browse (AC 5)', async () => {
    pick = async () => json({ cancelled: true })
    checks['C:\\typed'] = { ok: true, path: 'C:\\typed', claudeMd: false }
    const { user } = open()
    await user.type(folderField(), 'C:\\typed')
    await user.click(screen.getByRole('button', { name: 'Browse' }))
    await waitFor(() => expect(calls.some((c) => c.url === '/api/folders/pick')).toBe(true))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Browse' })).toHaveFocus())
    expect(folderField()).toHaveValue('C:\\typed')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('T14.05 Browse uses window.cc.pickFolder when it exists, and checks the path it returns (AC 1)', async () => {
    const pickFolder = vi.fn(async () => ({ path: 'C:\\SHORT~1\\app' }))
    setCc({ version: '2', pickFolder })
    checks['C:\\SHORT~1\\app'] = { ok: true, path: 'C:\\Long Name\\app', claudeMd: false }
    const { user } = open()
    await user.click(screen.getByRole('button', { name: 'Browse' }))
    await waitFor(() => expect(folderField()).toHaveValue('C:\\Long Name\\app'))
    expect(pickFolder).toHaveBeenCalledTimes(1)
    expect(calls.some((c) => c.url === '/api/folders/pick')).toBe(false)
    expect(calls.some((c) => c.url === '/api/folders/check' && (c.body as { folder: string }).folder === 'C:\\SHORT~1\\app')).toBe(true)
  })

  it('T14.05 a cancelled native dialog keeps what was typed (AC 2)', async () => {
    setCc({ pickFolder: async () => ({ cancelled: true }) })
    checks['C:\\typed'] = { ok: true, path: 'C:\\typed', claudeMd: false }
    const { user } = open()
    await user.type(folderField(), 'C:\\typed')
    await user.click(screen.getByRole('button', { name: 'Browse' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Browse' })).toHaveFocus())
    expect(folderField()).toHaveValue('C:\\typed')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('T14.05 without window.cc, Browse asks the API (AC 5)', async () => {
    pick = async () => json({ path: 'C:\\api' })
    checks['C:\\api'] = { ok: true, path: 'C:\\api', claudeMd: false }
    const { user } = open()
    await user.click(screen.getByRole('button', { name: 'Browse' }))
    await waitFor(() => expect(folderField()).toHaveValue('C:\\api'))
  })

  it('T05.03 a failed pick shows the Field error, typing clears it, and focus is on Browse (AC 5)', async () => {
    const { user } = open()
    await user.click(screen.getByRole('button', { name: 'Browse' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't open the folder picker. Type or paste the folder path instead.")
    expect(screen.getByRole('button', { name: 'Browse' })).toHaveFocus()
    await user.type(folderField(), 'C')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('T05.03 a picked path replaces the typed text, is checked and shows its canonical form', async () => {
    pick = async () => json({ path: 'C:\\SHORT~1\\app' })
    checks['C:\\SHORT~1\\app'] = { ok: true, path: 'C:\\Long Name\\app', claudeMd: false }
    const { user } = open()
    await user.type(folderField(), 'C:\\typed')
    await user.click(screen.getByRole('button', { name: 'Browse' }))
    await waitFor(() => expect(folderField()).toHaveValue('C:\\Long Name\\app'))
    expect(nameField()).toHaveValue('app')
  })

  it('T05.03 an answer to an older text is dropped', async () => {
    let release: () => void = () => {}
    const slow = new Promise<void>((resolve) => (release = resolve))
    const original = vi.mocked(fetch).getMockImplementation()!
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (url === '/api/folders/check' && JSON.parse(String(init?.body)).folder === 'C:\\old') await slow
      return original(url, init)
    })
    checks['C:\\old'] = { ok: true, path: 'C:\\old', notProject: 'home' }
    const { user } = open()
    await user.type(folderField(), 'C:\\old')
    await user.tab()
    await user.clear(folderField())
    await user.type(folderField(), 'C:\\new')
    release()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByText(/Pick a project folder/)).toBeNull()
  })

  it('T05.03 a used folder names the project with a link; an archived one offers Unarchive', async () => {
    checks['C:\\used'] = { ok: true, path: 'C:\\used', usedBy: { id: 'p1', name: 'Dashboards', archived: false } }
    checks['C:\\old'] = { ok: true, path: 'C:\\old', usedBy: { id: 'p2', name: 'Old Site', archived: true } }
    const { user } = open()
    await user.type(folderField(), 'C:\\used')
    await user.tab()
    expect(await screen.findByRole('alert')).toHaveTextContent('Dashboards already uses this folder.')
    expect(screen.getByRole('link', { name: 'Open Dashboards' })).toHaveAttribute('href', '/projects/p1')
    await user.clear(folderField())
    await user.type(folderField(), 'C:\\old')
    await user.tab()
    expect(await screen.findByRole('alert')).toHaveTextContent('Old Site is archived. Unarchive it instead?')
    expect(screen.getByRole('button', { name: 'Unarchive' })).toBeInTheDocument()
  })

  it('T05.03 Create project on a refused folder sends nothing (negative)', async () => {
    checks['C:\\tmp'] = { ok: true, path: 'C:\\tmp', notProject: 'temp' }
    const { user } = open()
    await user.type(folderField(), 'C:\\tmp')
    await user.click(create())
    expect(await screen.findByRole('alert')).toHaveTextContent('Pick a project folder, not a temporary folder.')
    expect(writes()).toEqual([])
  })

  it('T05.03 Create project creates the project, writes the instructions as typed, toasts and closes', async () => {
    checks['C:\\work\\app'] = { ok: true, path: 'C:\\work\\app', claudeMd: false }
    const { user, onClose } = open()
    await user.type(folderField(), 'C:\\work\\app')
    await user.click(screen.getByRole('textbox', { name: 'Instructions for Claude' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Instructions for Claude' }), { target: { value: 'Be brief.\n' } })
    await user.click(create())
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(writes().map((c) => [c.method, c.url])).toEqual([['POST', '/api/commands'], ['PUT', '/api/projects/p-new/claude-md']])
    expect(writes()[0].body).toMatchObject({ type: 'project.create', payload: { folder: 'C:\\work\\app', name: 'app' } })
    expect(writes()[1].body).toEqual({ text: 'Be brief.\n' })
    expect(toastStore.getState().current).toMatchObject({ tone: 'success', text: 'Created app' })
  })

  it('T05.03 a CLAUDE.md that could not be written is a warning toast and the project stays', async () => {
    checks['C:\\work\\app'] = { ok: true, path: 'C:\\work\\app', claudeMd: false }
    const base = vi.mocked(fetch).getMockImplementation()!
    vi.mocked(fetch).mockImplementation(async (url, init) => (init?.method === 'PUT' ? json({ error: 'The folder already has a CLAUDE.md.' }, 409) : base(url, init)))
    const { user, onClose } = open()
    await user.type(folderField(), 'C:\\work\\app')
    fireEvent.change(screen.getByRole('textbox', { name: 'Instructions for Claude' }), { target: { value: 'x' } })
    await user.click(create())
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(toastStore.getState().current).toMatchObject({ tone: 'warning', text: "Created app, but couldn't write CLAUDE.md: The folder already has a CLAUDE.md." })
  })
})
