import { spawnSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { appFolders } from '../../host/folders.ts'
import { resolveFolders } from './index.ts'

let root: string
let folder: string

beforeAll(async () => {
  // Under the working folder, not the OS temp folder, which is never a project folder.
  root = await fs.mkdtemp(path.join(process.cwd(), '.T02.05-'))
  folder = path.join(root, 'work')
  await fs.mkdir(folder)
  await fs.writeFile(path.join(root, 'file.txt'), 'x')
})

afterAll(() => fs.rm(root, { recursive: true, force: true }))

const create = (dir: unknown) => ({ type: 'project.create', payload: { folder: dir, name: 'x' } })

const refusal = async (body: unknown, excluded: string[] = []) => {
  const resolved = await resolveFolders(body, excluded)
  expect(resolved).toMatchObject({ status: 400 })
  return (resolved as { body: { error: string } }).body.error
}

describe('resolveFolders (R-PROJ-2, R-OS-10, R-OS-11, R-RUN-6)', () => {
  it('replaces the folder of project.create and project.changeFolder with its canonical path', async () => {
    const real = realpathSync.native(folder)
    for (const type of ['project.create', 'project.changeFolder']) {
      const resolved = await resolveFolders({ type, payload: { id: 'p', folder: path.join(folder, '..', 'work') }, expect: { rev: 1 } }, [])
      expect(resolved).toEqual({ body: { type, payload: { id: 'p', folder: real }, expect: { rev: 1 } } })
    }
  })

  it('passes every other command through untouched', async () => {
    const body = { type: 'task.create', payload: { title: 'x', folder: 'nowhere' } }
    expect(await resolveFolders(body, [])).toEqual({ body })
    expect(await resolveFolders(null, [])).toEqual({ body: null })
  })

  it('refuses a folder that is missing, a file and a relative path with the reason (negative)', async () => {
    expect(await refusal(create(path.join(root, 'gone')))).toMatch(/not on this machine/)
    expect(await refusal(create(path.join(root, 'file.txt')))).toBe('That is not a folder.')
    expect(await refusal(create('work'))).toMatch(/full path/)
    expect(await refusal(create(undefined))).toMatch(/full path/)
  })

  it('refuses the home folder (negative)', async () => {
    // The test setup points the real home at a temp folder, so a made-up home stands in.
    const home = vi.spyOn(os, 'homedir').mockReturnValue(realpathSync.native(folder))
    try {
      expect(await refusal(create(folder))).toBe('Pick a project folder, not your home folder.')
    } finally {
      home.mockRestore()
    }
  })

  it('refuses a temporary folder and the app data folder (negative)', async () => {
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'T02.05-'))
    try {
      expect(await refusal(create(temp))).toBe('Pick a project folder, not a temporary folder.')
    } finally {
      await fs.rm(temp, { recursive: true, force: true })
    }
    expect(await refusal(create(folder), [root])).toBe('Pick a project folder, not a temporary folder.')
  })
})

describe('the data folder in every spelling (BUG-022)', () => {
  const TEMP = 'Pick a project folder, not a temporary folder.'
  let data: string
  let link: string

  beforeAll(async () => {
    data = path.join(root, 'data')
    link = path.join(root, 'link')
    await fs.mkdir(path.join(data, 'backups'), { recursive: true })
    await fs.mkdir(path.join(data, 'conversations'))
    await fs.mkdir(path.join(root, 'data-other'))
    await fs.symlink(data, link, 'junction')
  })

  /** What `POST /api/commands` does: the app folders for the configured CC_DATA, then the folder check. */
  const answer = async (ccData: string, target: string) => resolveFolders(create(target), await appFolders(ccData))

  it('T05.09 refuses the data folder through a junction CC_DATA (AC 1)', async () => {
    expect(await answer(link, data)).toMatchObject({ status: 400, body: { error: TEMP } })
  })

  it('T05.09 refuses its backups and conversations subfolders (AC 2)', async () => {
    for (const sub of ['backups', 'conversations']) expect(await answer(link, path.join(data, sub))).toMatchObject({ status: 400, body: { error: TEMP } })
  })

  it('T05.09 refuses the data folder through the junction when CC_DATA is the long form (AC 3)', async () => {
    expect(await answer(data, link)).toMatchObject({ status: 400, body: { error: TEMP } })
  })

  it('T05.09 refuses the data folder when CC_DATA is its 8.3 short form (AC 1)', async (ctx) => {
    const result = spawnSync('cmd.exe', ['/d /s /c "for %I in ("' + data + '") do @echo %~sI"'], { windowsVerbatimArguments: true, encoding: 'utf8' })
    const short = result.stdout.trim()
    if (process.platform !== 'win32' || !short || short === data) return ctx.skip('8.3 names are off for this volume')
    expect(await answer(short, data)).toMatchObject({ status: 400, body: { error: TEMP } })
  })

  it('T05.09 accepts a sibling whose name starts with the data folder name (AC 6)', async () => {
    const other = path.join(root, 'data-other')
    expect(await answer(link, other)).toEqual({ body: create(realpathSync.native(other)) })
  })
})
