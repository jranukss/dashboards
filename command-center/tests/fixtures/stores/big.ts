/**
 * Generates `big.json`: 50 projects, 500 tasks and 30 linked sessions, all synthetic (T02.08).
 * Nothing is random, so the output is the same on every run. Regenerate after editing this file:
 * `node --experimental-strip-types --no-warnings=ExperimentalWarning tests/fixtures/stores/big.ts`
 * (stores.test.ts fails when big.json is out of date). The file holds the same placeholders as the
 * other stores; dev-fixtures.mjs resolves them at start.
 */
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type { ClaudeSession, Priority, Project, ProjectColor, Status, Store, Task } from '../../../shared/model.ts'

const PROJECTS = 50
const TASKS = 500
const SESSIONS = 30
const COLORS: ProjectColor[] = ['cobalt', 'violet', 'green', 'amber', 'rose', 'teal']
const STATUSES: Status[] = ['pending', 'pending', 'progress', 'waiting', 'review', 'done']
const PRIORITIES: Priority[] = ['none', 'low', 'none', 'medium', 'none', 'high']
const LABEL: Record<Status, string> = { pending: 'Pending', progress: 'In progress', waiting: 'Waiting', review: 'In review', done: 'Done' }
const VERBS = ['Draft', 'Review', 'Fix', 'Update', 'Plan', 'Check', 'Write', 'Tidy', 'Test', 'Document']
const THINGS = ['the signup flow', 'the pricing page', 'the export job', 'the weekly report', 'the search filters', 'the onboarding emails', 'the audit log', 'the billing page', 'the help centre', 'the release notes']

/** A timestamp field holds its placeholder until the store is resolved at start. */
const placeholder = (text: string) => text as unknown as number

export function bigStore(): Store {
  const projects: Project[] = Array.from({ length: PROJECTS }, (_, i) => {
    const n = String(i + 1).padStart(2, '0')
    return { id: `p-big-${n}`, name: `Big Project ${n}`, color: COLORS[i % COLORS.length], folder: `{{SANDBOX}}/big/Fixture Big Project ${n}`, createdAt: placeholder('{{NOW-40d}}'), rev: 1 }
  })
  let sessions = 0
  const records: ClaudeSession[] = []
  const tasks: Task[] = Array.from({ length: TASKS }, (_, i) => {
    const project = projects[i % PROJECTS]
    const status = STATUSES[(i * 7 + Math.floor(i / PROJECTS)) % STATUSES.length]
    const created = placeholder('{{NOW-5d}}')
    const moved = placeholder(`{{NOW-${1 + (i % 48)}h}}`)
    const history: Task['history'] = [{ at: created, status: 'pending', text: 'Created' }]
    if (status !== 'pending') history.push({ at: moved, status, text: `Moved to ${LABEL[status]}` })
    const task: Task = {
      id: `t-big-${String(i + 1).padStart(3, '0')}`,
      projectId: project.id,
      title: `${VERBS[i % VERBS.length]} ${THINGS[(i * 3) % THINGS.length]} (${i + 1})`,
      details: '',
      status,
      priority: PRIORITIES[(i * 5) % PRIORITIES.length],
      order: (Math.floor(i / PROJECTS) + 1) * 1024,
      createdAt: created,
      updatedAt: moved,
      history,
      rev: 1,
    }
    if (i % 4 === 0 && status !== 'done') task.due = `{{TODAY${(i % 21) - 7 >= 0 ? '+' : ''}${(i % 21) - 7}}}`
    if (status === 'done') task.doneAt = moved
    if (sessions < SESSIONS && (status === 'progress' || status === 'waiting' || status === 'review')) {
      sessions++
      const cliSessionId = `fx-big-${String(sessions).padStart(2, '0')}`
      if (sessions % 3 === 0) {
        task.session = { kind: 'desktop', folder: project.folder, prompt: task.title, startedAt: moved, cliSessionId, lastActivityAt: moved }
      } else {
        // As the schema-5 migration leaves a linked background run: a record the task points at.
        const id = `s-${task.id}`
        records.push({ id, claudeSessionId: cliSessionId, owner: { kind: 'task', taskId: task.id }, cwd: project.folder, title: task.title, view: 'chat', permissionMode: 'acceptEdits', state: status === 'waiting' ? 'waiting' : 'idle', createdAt: moved, updatedAt: moved, lastActivityAt: moved, rev: 1 })
        task.session = { kind: 'app', appSessionId: id, folder: project.folder, prompt: task.title, startedAt: moved }
      }
      if (status === 'waiting') Object.assign(task.session, { question: `Which approach for ${task.title.toLowerCase()}?`, askedAt: moved })
      if (status === 'review') task.session.finalText = 'Done. The change is ready to look at.'
    }
    return task
  })
  return {
    schemaVersion: 5,
    projects,
    tasks,
    sessions: records,
    notebooks: [{ id: 'weekly-sync', name: 'Weekly sync notes', dueWeekday: 2, clients: [], instructions: '', entries: [] }],
    deletedFolders: [],
    pendingDeletes: [],
    settings: { openIn: 'desktop', terminal: 'wt', assistantModel: 'opus', theme: 'system' },
    meta: {},
  }
}

export const bigJson = () => JSON.stringify(bigStore(), null, 1) + '\n'

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(path.join(import.meta.dirname, 'big.json'), bigJson())
}
