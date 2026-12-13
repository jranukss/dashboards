import { describe, expect, it } from 'vitest'
import type { ClaudeSession } from './model.ts'
import { runningSessions, sessionForTask, sessionsByOwner } from './sessions.ts'

const session = (id: string, owner: ClaudeSession['owner'], createdAt: number): ClaudeSession => ({
  id, claudeSessionId: `c-${id}`, accountId: 'system', owner, cwd: '/x', title: id, view: 'chat', permissionMode: 'default', state: 'idle', createdAt, updatedAt: createdAt, rev: 1,
})

const sessions = [
  session('s-late', { kind: 'task', taskId: 't-1' }, 30),
  session('s-early', { kind: 'task', taskId: 't-1' }, 10),
  session('s-other-task', { kind: 'task', taskId: 't-2' }, 20),
  session('s-proj', { kind: 'project', projectId: 'p-1' }, 5),
  session('s-proj-2', { kind: 'project', projectId: 'p-2' }, 6),
  session('s-gen', { kind: 'general' }, 1),
]

describe('sessionsByOwner', () => {
  it('picks one owner and lists its sessions oldest first', () => {
    expect(sessionsByOwner(sessions, { kind: 'task', taskId: 't-1' }).map((s) => s.id)).toEqual(['s-early', 's-late'])
    expect(sessionsByOwner(sessions, { kind: 'project', projectId: 'p-1' }).map((s) => s.id)).toEqual(['s-proj'])
    expect(sessionsByOwner(sessions, { kind: 'general' }).map((s) => s.id)).toEqual(['s-gen'])
  })

  it('finds nothing for an owner without sessions, and does not reorder its input (negative)', () => {
    expect(sessionsByOwner(sessions, { kind: 'task', taskId: 'none' })).toEqual([])
    expect(sessions[0].id).toBe('s-late')
  })
})

describe('sessionForTask', () => {
  it('follows the task link first, then falls back to the newest the task owns', () => {
    const task = { id: 't-1', session: { kind: 'app' as const, appSessionId: 's-early', folder: '/x', prompt: '', startedAt: 0 } }
    expect(sessionForTask({ sessions }, task)?.id).toBe('s-early')
    expect(sessionForTask({ sessions }, { id: 't-1' })?.id).toBe('s-late')
    expect(sessionForTask({ sessions }, { id: 't-1', session: { ...task.session, appSessionId: 'gone' } })?.id).toBe('s-late')
    expect(sessionForTask({ sessions }, { id: 't-9' })).toBeUndefined()
  })
})

describe('runningSessions', () => {
  const state = (id: string, owner: ClaudeSession['owner'], on: ClaudeSession['state']): ClaudeSession => ({ ...session(id, owner, 1), state: on })
  const tasks = [{ id: 't-1', projectId: 'p-1' }, { id: 't-2', projectId: 'p-2' }, { id: 't-general' }]

  it("lists the project's sessions and its tasks' that are working or waiting, and no others (T15.08)", () => {
    const all = [
      state('work', { kind: 'task', taskId: 't-1' }, 'working'),
      state('wait', { kind: 'project', projectId: 'p-1' }, 'waiting'),
      state('idle', { kind: 'project', projectId: 'p-1' }, 'idle'),
      state('stopped', { kind: 'task', taskId: 't-1' }, 'stopped'),
      state('failed', { kind: 'task', taskId: 't-1' }, 'failed'),
      state('other-project', { kind: 'task', taskId: 't-2' }, 'working'),
      state('other-owner', { kind: 'project', projectId: 'p-2' }, 'working'),
      state('general', { kind: 'general' }, 'working'),
      state('general-task', { kind: 'task', taskId: 't-general' }, 'working'),
    ]
    expect(runningSessions(all, tasks, 'p-1').map((s) => s.id)).toEqual(['work', 'wait'])
    expect(runningSessions(all, tasks, 'p-none')).toEqual([])
  })
})
