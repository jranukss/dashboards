import { realpathSync } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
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
