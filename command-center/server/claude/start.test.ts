import { describe, expect, it } from 'vitest'
import type { ClaudeSession, Project, Store as StoreData, Task } from '../../shared/model.ts'
import { taskPrompt } from '../../shared/prompt.ts'
import type { StoreBackend } from '../store/backend.ts'
import { emptyStore, openStore } from '../store/store.ts'
import { startable } from './start.ts'

const folder = 'C:\\work\\Playground'

const memory = (data: StoreData): StoreBackend => ({ load: async () => structuredClone(data), save: async () => undefined, watch: () => () => undefined })
const project = (id: string, over: Partial<Project> = {}): Project => ({ id, name: id === 'p-acme' ? 'Acme Portal' : 'Playground', color: 'cobalt', folder, createdAt: 1, rev: 1, ...over })
const task = (id: string, over: Partial<Task> = {}): Task => ({ id, projectId: 'p-play', title: id, details: '', status: 'pending', priority: 'none', order: 1024, createdAt: 1, updatedAt: 1, history: [], rev: 1, ...over })
const conversation = (taskId: string): ClaudeSession => ({
  id: `s-${taskId}`,
  claudeSessionId: 'c',
  accountId: 'system',
  owner: { kind: 'task', taskId },
  cwd: folder,
  title: taskId,
  view: 'chat',
  permissionMode: 'default',
  readOnly: true,
  state: 'idle',
  createdAt: 1,
  updatedAt: 1,
  rev: 1,
})

async function setup(tasks: Task[], projects: Project[] = [project('p-play')], sessions: ClaudeSession[] = []) {
  return openStore(memory({ ...emptyStore(), projects, tasks, sessions }))
}

describe('taskPrompt', () => {
  it('is the title, a blank line and the trimmed details; the title alone when there are none (R-CL-2)', () => {
    expect(taskPrompt({ title: 'T', details: '  body\nmore \n' })).toBe('T\n\nbody\nmore')
    expect(taskPrompt({ title: 'T', details: ' \n' })).toBe('T')
  })
})

describe('startable', () => {
  it('gives the task its project and the prompt Claude is given: the title and details, or the one the dialog edited', async () => {
    const store = await setup([task('t-a', { title: 'Write checklist', details: 'Steps & notes' })])
    expect(startable(store, 't-a')).toMatchObject({ ok: true, project: { id: 'p-play' }, prompt: 'Write checklist\n\nSteps & notes' })
    expect(startable(store, 't-a', 'Do it my way')).toMatchObject({ ok: true, prompt: 'Do it my way' })
    await store.close()
  })

  it('refuses what has no Start in Claude: general, Done, linked, with a conversation, archived, gone, bad prompt (negative)', async () => {
    const store = await setup(
      [
        task('t-general', { projectId: undefined }),
        task('t-done', { status: 'done' }),
        task('t-linked', { status: 'progress', session: { kind: 'app', folder, prompt: 'p', startedAt: 1, appSessionId: 's-t-linked' } }),
        task('t-chat', { chat: { sessionId: 's', startedAt: 1, messages: [] } }),
        task('t-talk'),
        task('t-old', { projectId: 'p-old' }),
        task('t-ok'),
      ],
      [project('p-play'), project('p-old', { closedAt: 5 })],
      [conversation('t-talk')],
    )
    for (const id of ['t-general', 't-done', 't-linked', 't-chat', 't-talk', 't-old']) expect(startable(store, id), id).toMatchObject({ ok: false, status: 409 })
    expect(startable(store, 't-gone')).toMatchObject({ ok: false, status: 404 })
    expect(startable(store, 't-ok', '  ')).toMatchObject({ ok: false, status: 400 })
    expect(startable(store, 't-ok', 5)).toMatchObject({ ok: false, status: 400 })
    await store.close()
  })
})
