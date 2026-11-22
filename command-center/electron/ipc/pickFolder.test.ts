import { describe, expect, it, vi } from 'vitest'
import { PICK_FOLDER_CHANNEL, registerPickFolder } from './pickFolder.ts'

const ORIGIN = 'http://127.0.0.1:5555'

type Answer = { canceled: boolean; filePaths: string[] }
type Handler = (event: unknown) => Promise<unknown>

function setup(options: { answer?: Answer; env?: NodeJS.ProcessEnv; origin?: string | undefined } = {}) {
  let handler: Handler | undefined
  const ipc = { handle: vi.fn((_channel: string, fn: Handler) => (handler = fn)) }
  const window = { id: 'window' }
  const release: { resolve?: (value: Answer) => void } = {}
  const showOpenDialog = vi.fn((..._args: unknown[]) => (options.answer ? Promise.resolve(options.answer) : new Promise<Answer>((resolve) => (release.resolve = resolve))))
  registerPickFolder({
    ipc: ipc as never,
    dialog: { showOpenDialog } as never,
    window: () => window as never,
    origin: () => ('origin' in options ? options.origin : ORIGIN),
    env: options.env ?? {},
  })
  const call = (url: string) => handler!({ senderFrame: { url } })
  return { ipc, window, showOpenDialog, call, release, bare: () => handler!({}) }
}

describe('T14.05 cc:pick-folder', () => {
  it('registers the channel and opens a folder dialog owned by the window (AC 1)', async () => {
    const { ipc, window, showOpenDialog, call } = setup({ answer: { canceled: false, filePaths: ['C:\\Users\\me\\Project'] } })
    expect(ipc.handle.mock.calls[0]![0]).toBe(PICK_FOLDER_CHANNEL)
    expect(await call(`${ORIGIN}/projects`)).toEqual({ path: 'C:\\Users\\me\\Project' })
    expect(showOpenDialog).toHaveBeenCalledWith(window, { properties: ['openDirectory'] })
  })

  it('answers cancelled when the dialog is cancelled or returns nothing (AC 2)', async () => {
    expect(await setup({ answer: { canceled: true, filePaths: [] } }).call(`${ORIGIN}/`)).toEqual({ cancelled: true })
    expect(await setup({ answer: { canceled: false, filePaths: [] } }).call(`${ORIGIN}/`)).toEqual({ cancelled: true })
  })

  it('refuses a sender from another origin, a file page and a frame with no url, without opening the dialog (AC 6)', async () => {
    const { showOpenDialog, call, bare } = setup({ answer: { canceled: false, filePaths: ['C:\\x'] } })
    for (const url of ['http://127.0.0.1:5556/', 'http://localhost:5555/', 'https://example.com/', 'file:///C:/startup.html', 'not a url', '']) {
      await expect(call(url)).rejects.toThrow('refused')
    }
    await expect(bare()).rejects.toThrow('refused')
    expect(showOpenDialog).not.toHaveBeenCalled()
  })

  it('refuses every call while the helper origin is not known yet', async () => {
    const { showOpenDialog, call } = setup({ origin: undefined, answer: { canceled: false, filePaths: ['C:\\x'] } })
    await expect(call(`${ORIGIN}/`)).rejects.toThrow('refused')
    expect(showOpenDialog).not.toHaveBeenCalled()
  })

  it('opens one dialog at a time: a second call while one is open shares its answer', async () => {
    const { showOpenDialog, call, release } = setup()
    const first = call(`${ORIGIN}/`)
    const second = call(`${ORIGIN}/`)
    release.resolve!({ canceled: false, filePaths: ['C:\\one'] })
    expect(await Promise.all([first, second])).toEqual([{ path: 'C:\\one' }, { path: 'C:\\one' }])
    expect(showOpenDialog).toHaveBeenCalledTimes(1)
  })

  it('opens a new dialog after the last one closed', async () => {
    const { showOpenDialog, call, release } = setup()
    const first = call(`${ORIGIN}/`)
    release.resolve!({ canceled: true, filePaths: [] })
    await first
    const second = call(`${ORIGIN}/`)
    release.resolve!({ canceled: true, filePaths: [] })
    await second
    expect(showOpenDialog).toHaveBeenCalledTimes(2)
  })

  it('CC_FOLDER_PICK_RESULT stands in for the dialog, as it does for the API (R-Q-3)', async () => {
    const cancel = setup({ env: { CC_FOLDER_PICK_RESULT: 'cancel' } })
    expect(await cancel.call(`${ORIGIN}/`)).toEqual({ cancelled: true })
    const path = setup({ env: { CC_FOLDER_PICK_RESULT: 'C:\\Fixture\\folder' } })
    expect(await path.call(`${ORIGIN}/`)).toEqual({ path: 'C:\\Fixture\\folder' })
    const error = setup({ env: { CC_FOLDER_PICK_RESULT: 'error' } })
    await expect(error.call(`${ORIGIN}/`)).rejects.toThrow('The folder picker failed.')
    for (const stub of [cancel, path, error]) expect(stub.showOpenDialog).not.toHaveBeenCalled()
  })

  it('a dialog that fails rejects, and the next call still opens one', async () => {
    const { showOpenDialog, call } = setup({ answer: { canceled: true, filePaths: [] } })
    showOpenDialog.mockRejectedValueOnce(new Error('boom'))
    await expect(call(`${ORIGIN}/`)).rejects.toThrow('The folder picker failed.')
    expect(await call(`${ORIGIN}/`)).toEqual({ cancelled: true })
  })
})
