import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { ClaudeSession, GitState, Meeting, Notebook, NotebookEntry, Project, PullRequest, RunMode, Status, Task } from './types'
import { STATUS_LABEL } from './types'
import { PROJECT_COLORS, seedGit, seedMeetings, seedNotebooks, seedProjects, seedTasks } from './seed'
import { agentTurn } from '../lib/notebookAgent'
import { cycleEnd } from '../lib/cycle'
import { taskPrompt, uid } from '../lib/util'
import { simulateReply } from '../lib/chatSim'
import { byOrder, orderBetween, topOrder } from '../lib/order'
import { folderName, sha } from '../lib/folders'
import { StaleData, api } from '../lib/api'
import type { ClaudeProject, SessionInfo } from '../lib/api'

/* ------------------------------------------------------------------ data */

interface Data {
  projects: Project[]
  tasks: Task[]
  git: Record<string, GitState>
  notebooks: Notebook[]
  /** Claude folders you deleted as projects; they are not imported again. Lower-case paths. */
  ignoredFolders?: string[]
}

const folderKey = (f: string) => f.replace(/[\\/]+$/, '').toLowerCase()

/** Git state for a folder imported from Claude: real repo flag and branch, no simulated history. */
function importedGit(p: ClaudeProject): GitState {
  return {
    isRepo: p.isRepo,
    defaultBranch: p.isRepo ? 'main' : '',
    currentBranch: p.branch ?? '',
    dirtyFiles: 0,
    contextFiles: p.claudeMd !== undefined ? ['CLAUDE.md'] : [],
    branches: p.branch ? [{ name: p.branch, ahead: 0, behind: 0, updatedAt: p.lastActivityAt }] : [],
    prs: [],
    commits: [],
  }
}

export interface RunOptions {
  prompt: string
  mode: RunMode
  /** New branch to create. Empty: work on the folder's current branch. */
  newBranch?: string
  worktree: boolean
  openPr: boolean
}

type Action =
  | { type: 'reset'; data: Data }
  | { type: 'addProject'; project: Project; git: GitState }
  | { type: 'updateProject'; id: string; patch: Partial<Project>; git?: GitState }
  | { type: 'deleteProject'; id: string }
  | { type: 'importProjects'; found: ClaudeProject[] }
  | { type: 'initGit'; projectId: string; now: number }
  | { type: 'addTask'; task: Task }
  | { type: 'updateTask'; id: string; patch: Partial<Task> }
  | { type: 'moveTask'; id: string; status: Status; text: string; now: number }
  | { type: 'deleteTask'; id: string }
  | { type: 'nbSend'; id: string; text: string; now: number; cycle: string; sessionId: string }
  | { type: 'nbReply'; id: string; text: string; now: number; entries: NotebookEntry[]; pending: string[] }
  | { type: 'nbUpdate'; id: string; patch: Partial<Notebook> }
  | { type: 'nbEntries'; id: string; fn: (entries: NotebookEntry[]) => NotebookEntry[] }
  | { type: 'placeTask'; id: string; status: Status; prevId?: string; nextId?: string; now: number }
  | { type: 'chatSend'; id: string; text: string; now: number; sessionId: string }
  | { type: 'chatReply'; id: string; text: string; now: number }
  | { type: 'startClaude'; id: string; opts: RunOptions; now: number; sessionId: string; real: boolean }
  | { type: 'sessionSync'; id: string; info: SessionInfo; now: number }
  | { type: 'reply'; id: string; text: string; now: number }
  | { type: 'viewed'; id: string }
  | { type: 'createPr'; taskId: string; now: number }
  | { type: 'mergePr'; projectId: string; number: number; now: number }
  | { type: 'closePr'; projectId: string; number: number; now: number }
  | { type: 'fixChecks'; taskId: string; now: number }
  | { type: 'tick'; now: number }

// v3: the prototype starts from the real Claude projects snapshot, so older browser saves are dropped.
const STORAGE_KEY = 'command-center:v3'

function freshData(): Data {
  return { projects: seedProjects(), tasks: seedTasks(), git: seedGit(), notebooks: seedNotebooks() }
}

/** Brings data saved by an older version up to date. Undefined when it is not usable. */
function migrate(d: Data | undefined): Data | undefined {
  if (!d || !Array.isArray(d.projects) || !Array.isArray(d.tasks) || !d.git) return undefined
  // Old purpose-based notes were removed (2026-10-15).
  delete (d as Data & { notes?: unknown }).notes
  // Saves from before notebooks existed get the sample notebook.
  if (!Array.isArray(d.notebooks)) d.notebooks = seedNotebooks()
  d.notebooks = d.notebooks.map((nb) => (nb.chat?.replying ? { ...nb, chat: { ...nb.chat, replying: false } } : nb))
  // A reply that was in flight when the page closed will not arrive; the real app re-reads the transcript.
  d.tasks = d.tasks.map((t) => (t.chat?.replying ? { ...t, chat: { ...t.chat, replying: false } } : t))
  // Older saves kept a "project brief"; it now lives in the folder's CLAUDE.md.
  d.projects = d.projects.map((p) => {
    const { context, ...rest } = p as typeof p & { context?: string }
    return context && rest.claudeMd === undefined ? { ...rest, claudeMd: context } : rest
  })
  return d
}

function loadData(): Data {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const d = raw ? migrate(JSON.parse(raw) as Data) : undefined
    if (d) return d
  } catch {
    /* storage unavailable: fall back to sample data */
  }
  return freshData()
}

/** Background runs end with this line when Claude needs you (see server/api.ts). */
const NEEDS_INPUT = '[NEEDS INPUT]'
/**
 * Claude handed the turn back with a question, so the task waits for you instead of going to review:
 * the explicit marker, or failing that a question near the end of its last message.
 */
const asksSomething = (text?: string) => !!text && (text.includes(NEEDS_INPUT) || text.slice(-300).includes('?'))
const withoutMarker = (text?: string) => text?.replace(NEEDS_INPUT, '').trim()

const ACTIVITIES = ['Reading the codebase', 'Planning the change', 'Editing {file}', 'Running tests', 'Fixing a type error', 'Editing {file}', 'Running the linter', 'Writing tests']

const QUESTIONS = [
  'I can do this two ways: a small change in the existing component, or a new component with its own tests. Which do you prefer?',
  'The spec does not say what should happen when the list is empty. Show an empty state with a button, or hide the section?',
  'Two tests were already failing before my change. Should I fix them as part of this task or leave them?',
  'Should this be behind a setting, or always on?',
]

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
const fileFor = (title: string) =>
  title.replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join('') + '.tsx'
const turnLength = () => 18_000 + Math.random() * 14_000
const CHECKS_MS = 12_000

/** Status change. The task goes to the top of its new column. */
function withHistory(t: Task, status: Status, text: string, now: number): Task {
  return { ...t, status, order: topOrder(now), updatedAt: now, history: [...t.history, { at: now, status, text }] }
}

function withGit(state: Data, projectId: string, fn: (g: GitState) => GitState): Data {
  const g = state.git[projectId]
  return g ? { ...state, git: { ...state.git, [projectId]: fn(g) } } : state
}

function openPr(state: Data, task: Task, now: number): { state: Data; number?: number } {
  const g = state.git[task.projectId ?? '']
  const s = task.session
  if (!g?.isRepo || !s?.branch || s.branch === g.defaultBranch) return { state }
  const number = Math.max(0, ...g.prs.map((p) => p.number)) + 1
  const pr: PullRequest = {
    number, title: task.title, branch: s.branch, base: g.defaultBranch, taskId: task.id, state: 'open',
    checks: 'running', checksDoneAt: now + CHECKS_MS, review: 'pending', createdAt: now, updatedAt: now,
    additions: 40 + Math.round(Math.random() * 220), deletions: Math.round(Math.random() * 40), files: 2 + Math.round(Math.random() * 7),
  }
  return { state: withGit(state, task.projectId!, (x) => ({ ...x, prs: [pr, ...x.prs] })), number }
}

function addCommits(state: Data, task: Task, now: number): Data {
  const branch = task.session?.branch
  if (!branch) return state
  return withGit(state, task.projectId!, (g) => ({
    ...g,
    branches: g.branches.map((b) => (b.name === branch ? { ...b, ahead: b.ahead + 1, updatedAt: now } : b)),
    commits: [{ sha: sha(), message: task.title, at: now, branch, author: 'claude' }, ...g.commits],
  }))
}

function reducer(state: Data, a: Action): Data {
  switch (a.type) {
    case 'reset':
      return a.data
    case 'addProject':
      return { ...state, projects: [...state.projects, a.project], git: { ...state.git, [a.project.id]: a.git } }
    case 'updateProject':
      return {
        ...state,
        projects: state.projects.map((p) => (p.id === a.id ? { ...p, ...a.patch } : p)),
        git: a.git ? { ...state.git, [a.id]: a.git } : state.git,
      }
    case 'deleteProject': {
      const git = { ...state.git }
      delete git[a.id]
      const folder = state.projects.find((p) => p.id === a.id)?.folder
      // Deleting a Claude folder's project means "don't show it", so it is not imported again.
      const ignoredFolders = folder ? [...new Set([...(state.ignoredFolders ?? []), folderKey(folder)])] : state.ignoredFolders
      return { ...state, ignoredFolders, projects: state.projects.filter((p) => p.id !== a.id), tasks: state.tasks.filter((t) => t.projectId !== a.id), git }
    }
    case 'importProjects': {
      // Folders Claude has worked in become projects, like bot-crossing's colony. Existing ones are left alone.
      const known = new Set([...state.projects.map((p) => (p.folder ? folderKey(p.folder) : '')), ...(state.ignoredFolders ?? [])])
      const fresh = a.found.filter((f) => !known.has(folderKey(f.folder)))
      if (!fresh.length) return state
      const projects = [...state.projects]
      const git = { ...state.git }
      for (const f of fresh) {
        const id = uid('p')
        projects.push({ id, name: f.name, color: PROJECT_COLORS[projects.length % PROJECT_COLORS.length], folder: f.folder, claudeMd: f.claudeMd })
        git[id] = importedGit(f)
      }
      return { ...state, projects, git }
    }
    case 'initGit':
      return withGit(state, a.projectId, (g) => ({
        ...g, isRepo: true, defaultBranch: 'main', currentBranch: 'main',
        branches: [{ name: 'main', ahead: 0, behind: 0, updatedAt: a.now }],
        commits: [{ sha: sha(), message: 'Initial commit', at: a.now, branch: 'main', author: 'you' }],
      }))
    case 'addTask':
      return { ...state, tasks: [...state.tasks, a.task] }
    case 'updateTask':
      return { ...state, tasks: state.tasks.map((t) => (t.id === a.id ? { ...t, ...a.patch, updatedAt: Date.now() } : t)) }
    case 'moveTask':
      return {
        ...state,
        tasks: state.tasks.map((t) => {
          if (t.id !== a.id || t.status === a.status) return t
          const moved = withHistory(t, a.status, a.text, a.now)
          // Moving a Claude task by hand stops the simulated turn.
          if (moved.session && a.status !== 'in_progress') moved.session = { ...moved.session, turnEndsAt: undefined }
          return moved
        }),
      }
    case 'placeTask': {
      // Drag and drop: put the task between two neighbours in a column, changing status if needed.
      const t = state.tasks.find((x) => x.id === a.id)
      if (!t) return state
      let tasks = state.tasks
      const find = (id?: string) => (id ? tasks.find((x) => x.id === id) : undefined)
      let order = orderBetween(find(a.prevId), find(a.nextId), a.now)
      if (order === null) {
        // Gap used up after many drags in the same spot: space the column out again.
        const column = tasks.filter((x) => x.projectId === t.projectId && x.status === a.status && x.id !== t.id).sort(byOrder)
        const spaced = new Map(column.map((x, i) => [x.id, (i + 1) * 1024]))
        tasks = tasks.map((x) => (spaced.has(x.id) ? { ...x, order: spaced.get(x.id) } : x))
        order = orderBetween(find(a.prevId), find(a.nextId), a.now)!
      }
      return {
        ...state,
        tasks: tasks.map((x) => {
          if (x.id !== a.id) return x
          if (x.status === a.status) return { ...x, order }
          const moved = withHistory(x, a.status, `Moved to ${STATUS_LABEL[a.status]}`, a.now)
          if (moved.session && a.status !== 'in_progress') moved.session = { ...moved.session, turnEndsAt: undefined }
          return { ...moved, order }
        }),
      }
    }
    case 'nbSend':
      return {
        ...state,
        notebooks: state.notebooks.map((nb) => {
          if (nb.id !== a.id) return nb
          // Each cycle gets a fresh assistant session.
          const chat = nb.chat?.cycle === a.cycle ? nb.chat : { cycle: a.cycle, sessionId: a.sessionId, messages: [] }
          return { ...nb, chat: { ...chat, replying: true, messages: [...chat.messages, { role: 'you', text: a.text, at: a.now }] } }
        }),
      }
    case 'nbReply':
      return {
        ...state,
        notebooks: state.notebooks.map((nb) =>
          nb.id !== a.id || !nb.chat
            ? nb
            : {
                ...nb,
                entries: [...nb.entries, ...a.entries],
                chat: { ...nb.chat, replying: false, pending: a.pending, messages: [...nb.chat.messages, { role: 'claude', text: a.text, at: a.now, filed: a.entries.length ? a.entries.map((e) => e.id) : undefined }] },
              },
        ),
      }
    case 'nbUpdate':
      return { ...state, notebooks: state.notebooks.map((nb) => (nb.id === a.id ? { ...nb, ...a.patch } : nb)) }
    case 'nbEntries':
      return { ...state, notebooks: state.notebooks.map((nb) => (nb.id === a.id ? { ...nb, entries: a.fn(nb.entries) } : nb)) }
    case 'chatSend':
      return {
        ...state,
        tasks: state.tasks.map((t) => {
          if (t.id !== a.id) return t
          const chat = t.chat ?? { sessionId: a.sessionId, messages: [], startedAt: a.now }
          const started = !t.chat ? { history: [...t.history, { at: a.now, status: t.status, text: 'Started a conversation with Claude' }] } : {}
          return { ...t, ...started, updatedAt: a.now, chat: { ...chat, replying: true, messages: [...chat.messages, { role: 'you', text: a.text, at: a.now }] } }
        }),
      }
    case 'chatReply':
      return {
        ...state,
        tasks: state.tasks.map((t) =>
          t.id === a.id && t.chat ? { ...t, updatedAt: a.now, chat: { ...t.chat, replying: false, messages: [...t.chat.messages, { role: 'claude', text: a.text, at: a.now }] } } : t,
        ),
      }
    case 'deleteTask':
      return { ...state, tasks: state.tasks.filter((t) => t.id !== a.id) }
    case 'startClaude': {
      const t = state.tasks.find((x) => x.id === a.id)
      if (!t) return state
      const project = state.projects.find((p) => p.id === t.projectId)
      const g = state.git[t.projectId ?? '']
      const repo = !!g?.isRepo
      const branch = repo ? a.opts.newBranch || g!.currentBranch : ''
      const worktree = repo && a.opts.newBranch && a.opts.worktree && project?.folder ? `${project.folder}-wt\\${a.opts.newBranch.split('/').pop()}` : undefined
      const session: ClaudeSession = {
        id: a.sessionId,
        real: a.real || undefined,
        branch,
        worktree,
        openPr: repo && a.opts.openPr && branch !== g!.defaultBranch,
        model: 'Opus 5.5',
        mode: a.opts.mode,
        prompt: a.opts.prompt,
        activity: 'Starting Claude',
        startedAt: a.now,
        lastActivityAt: a.now,
        turnEndsAt: a.real ? undefined : a.now + turnLength(),
        asked: 0,
        turns: 0,
        transcriptKb: 4,
      }
      const where = a.opts.mode === 'desktop' ? 'in Claude desktop' : a.opts.mode === 'terminal' ? 'in a new terminal' : 'in the background'
      const on = repo ? (a.opts.newBranch ? ` on new branch ${branch}${worktree ? ' (worktree)' : ''}` : ` on ${branch}`) : ''
      let next: Data = {
        ...state,
        tasks: state.tasks.map((x) =>
          x.id === a.id ? withHistory({ ...x, owner: 'claude', description: x.description || a.opts.prompt, session }, 'in_progress', `Started ${where}${on}`, a.now) : x,
        ),
      }
      if (repo && a.opts.newBranch && !g!.branches.some((b) => b.name === a.opts.newBranch)) {
        next = withGit(next, t.projectId!, (x) => ({ ...x, branches: [...x.branches, { name: a.opts.newBranch!, taskId: t.id, ahead: 0, behind: 0, updatedAt: a.now, worktree }] }))
      }
      return next
    }
    case 'reply':
      return {
        ...state,
        tasks: state.tasks.map((t) => {
          if (t.id !== a.id || !t.session) return t
          const session = { ...t.session, question: undefined, viewed: false, activity: 'Reading your answer', lastActivityAt: a.now, turnEndsAt: t.session.real ? undefined : a.now + turnLength(), turns: t.session.turns + 1 }
          return withHistory({ ...t, session }, 'in_progress', `You replied: “${a.text.trim().slice(0, 80)}”`, a.now)
        }),
      }
    case 'sessionSync':
      // Status of a real session, read from ~/.claude by the local API.
      return {
        ...state,
        tasks: state.tasks.map((t) => {
          if (t.id !== a.id || !t.session?.real) return t
          const i = a.info
          const session: ClaudeSession = {
            ...t.session,
            // The desktop app picks its own session id; follow that one from now on.
            id: i.linkedId ?? t.session.id,
            activity: i.activity ?? t.session.activity,
            lastActivityAt: i.lastActivityAt ? Math.round(i.lastActivityAt) : t.session.lastActivityAt,
            turns: i.turns ?? t.session.turns,
            transcriptKb: i.transcriptKb ?? t.session.transcriptKb,
          }
          // Waiting or in review, and Claude is working again: you answered it (e.g. in the desktop app).
          if (t.status === 'waiting' || t.status === 'review') {
            if (i.state !== 'running') return { ...t, session }
            return withHistory({ ...t, session: { ...session, question: undefined, viewed: false } }, 'in_progress', 'Claude is working again', a.now)
          }
          if (t.status !== 'in_progress') return { ...t, session }
          if (i.state === 'error') {
            const question = `Claude stopped with an error: ${i.error ?? 'unknown error'}. Reply to try again.`
            return withHistory({ ...t, session: { ...session, question, viewed: false, activity: 'Stopped' } }, 'waiting', 'Claude stopped with an error', a.now)
          }
          // A terminal session that is idle has handed the turn back to you.
          if (i.state === 'idle' || (i.state === 'finished' && asksSomething(i.lastText))) {
            // Whole message: the drawer scrolls it, and the card shortens it.
            const question = withoutMarker(i.lastText) || 'Claude is waiting for you in the terminal.'
            return withHistory({ ...t, session: { ...session, question, viewed: false, asked: session.asked + 1, activity: 'Waiting for your answer' } }, 'waiting', 'Claude finished its turn with a question', a.now)
          }
          if (i.state === 'finished') {
            return withHistory({ ...t, session: { ...session, question: undefined, activity: 'Finished', lastText: withoutMarker(i.lastText) } }, 'review', 'Claude finished. Ready for your review', a.now)
          }
          return { ...t, session }
        }),
      }
    case 'viewed':
      return { ...state, tasks: state.tasks.map((t) => (t.id === a.id && t.session ? { ...t, session: { ...t.session, viewed: true } } : t)) }
    case 'createPr': {
      const t = state.tasks.find((x) => x.id === a.taskId)
      if (!t || t.pr) return state
      const res = openPr(state, t, a.now)
      if (!res.number) return state
      return { ...res.state, tasks: res.state.tasks.map((x) => (x.id === t.id ? { ...withHistory(x, x.status, `Opened pull request #${res.number}`, a.now), pr: res.number } : x)) }
    }
    case 'mergePr': {
      const g = state.git[a.projectId]
      const pr = g?.prs.find((p) => p.number === a.number)
      if (!g || !pr) return state
      const next = withGit(state, a.projectId, (x) => ({
        ...x,
        prs: x.prs.map((p) => (p.number === a.number ? { ...p, state: 'merged', updatedAt: a.now } : p)),
        branches: x.branches.filter((b) => b.name !== pr.branch).map((b) => (b.name !== x.defaultBranch ? { ...b, behind: b.behind + 1 } : b)),
        commits: [{ sha: sha(), message: `Merge pull request #${pr.number} from ${pr.branch}`, at: a.now, branch: x.defaultBranch, author: 'you' }, ...x.commits],
      }))
      return {
        ...next,
        tasks: next.tasks.map((t) =>
          t.id === pr.taskId ? withHistory({ ...t, session: t.session ? { ...t.session, worktree: undefined, turnEndsAt: undefined } : t.session }, 'done', `Pull request #${pr.number} merged into ${pr.base}`, a.now) : t,
        ),
      }
    }
    case 'closePr':
      return withGit(state, a.projectId, (x) => ({ ...x, prs: x.prs.map((p) => (p.number === a.number ? { ...p, state: 'closed', updatedAt: a.now } : p)) }))
    case 'fixChecks': {
      const t = state.tasks.find((x) => x.id === a.taskId)
      if (!t?.session) return state
      return {
        ...state,
        tasks: state.tasks.map((x) =>
          x.id === t.id ? withHistory({ ...x, session: { ...x.session!, asked: 1, activity: 'Reading the failing checks', lastActivityAt: a.now, turnEndsAt: a.now + turnLength() } }, 'in_progress', `Asked Claude to fix the failing checks on #${t.pr}`, a.now) : x,
        ),
      }
    }
    case 'tick': {
      let next = state
      let changed = false

      // Pull request checks finish.
      for (const [pid, g] of Object.entries(state.git)) {
        if (g.prs.some((p) => p.state === 'open' && p.checks === 'running' && p.checksDoneAt && a.now >= p.checksDoneAt)) {
          changed = true
          next = withGit(next, pid, (x) => ({ ...x, prs: x.prs.map((p) => (p.state === 'open' && p.checks === 'running' && p.checksDoneAt && a.now >= p.checksDoneAt ? { ...p, checks: 'passing', checksDoneAt: undefined, updatedAt: a.now } : p)) }))
        }
      }

      // Claude sessions in closed projects are paused until the project is reopened.
      const closed = new Set(state.projects.filter((p) => p.closedAt).map((p) => p.id))
      for (const t of state.tasks) {
        const s = t.session
        if (t.status !== 'in_progress' || !s || s.real || closed.has(t.projectId ?? '')) continue
        if (s.turnEndsAt && a.now >= s.turnEndsAt) {
          changed = true
          if (s.asked === 0) {
            const question = QUESTIONS[hash(t.id) % QUESTIONS.length]
            next = { ...next, tasks: next.tasks.map((x) => (x.id === t.id ? withHistory({ ...x, session: { ...s, question, viewed: false, asked: 1, activity: 'Waiting for your answer', lastActivityAt: a.now, turnEndsAt: undefined } }, 'waiting', 'Claude finished its turn with a question', a.now) : x)) }
            continue
          }
          // Finished: commit, then open a PR or re-run checks on the existing one.
          next = addCommits(next, t, a.now)
          const finished = { ...t, session: { ...s, activity: 'Finished', lastActivityAt: a.now, turnEndsAt: undefined } }
          let text = 'Claude finished. Ready for your review'
          let pr = t.pr
          if (t.pr) {
            next = withGit(next, t.projectId!, (x) => ({ ...x, prs: x.prs.map((p) => (p.number === t.pr ? { ...p, checks: 'running', checksDoneAt: a.now + CHECKS_MS, updatedAt: a.now } : p)) }))
            text = `Claude pushed fixes to #${t.pr}. Checks are running`
          } else if (s.openPr) {
            const res = openPr(next, finished, a.now)
            next = res.state
            if (res.number) {
              pr = res.number
              text = `Claude finished and opened pull request #${res.number}`
            }
          }
          next = { ...next, tasks: next.tasks.map((x) => (x.id === t.id ? { ...withHistory(finished, 'review', text, a.now), pr } : x)) }
          continue
        }
        if (a.now - s.lastActivityAt > 6_000) {
          changed = true
          const i = (ACTIVITIES.indexOf(s.activity.replace(fileFor(t.title), '{file}')) + 1) % ACTIVITIES.length
          const session = { ...s, activity: ACTIVITIES[i].replace('{file}', fileFor(t.title)), lastActivityAt: a.now, turns: s.turns + 1, transcriptKb: s.transcriptKb + Math.round(4 + Math.random() * 18) }
          next = { ...next, tasks: next.tasks.map((x) => (x.id === t.id ? { ...x, session } : x)) }
        }
      }
      return changed ? next : state
    }
  }
}

/* -------------------------------------------------------------- ui state */

export type View = { name: 'home' } | { name: 'general' } | { name: 'notebook'; notebookId: string } | { name: 'project'; projectId: string; tab?: ProjectTab } | { name: 'due' }
export type ProjectTab = 'board' | 'code' | 'context'

export interface AddTaskPreset {
  title?: string
  /** Start with "No project" selected. */
  general?: boolean
  projectId?: string
  description?: string
  owner?: 'you' | 'claude'
  due?: string
  priority?: Task['priority']
  status?: Status
  startNow?: boolean
}

export type Dialog =
  | { type: 'addTask'; preset?: AddTaskPreset }
  | { type: 'run'; taskId?: string; prompt?: string }
  | { type: 'command'; text?: string }
  | { type: 'project' }
  | null

export interface Toast {
  id: string
  text: string
  tone?: 'ok' | 'info' | 'warn'
  action?: { label: string; run: () => void }
}

export interface SystemNote {
  id: string
  title: string
  body: string
  taskId?: string
}

/* ----------------------------------------------------------------- store */

function useStoreValue() {
  const [data, dispatch] = useReducer(reducer, undefined, loadData)
  const [meetings] = useState<Meeting[]>(() => seedMeetings())
  const [now, setNow] = useState(() => Date.now())
  const [view, setView] = useState<View>({ name: 'home' })
  const [dialog, setDialog] = useState<Dialog>(null)
  const [taskId, openTask] = useState<string | null>(null)
  const dataRef = useRef(data)
  dataRef.current = data
  const taskIdRef = useRef(taskId)
  taskIdRef.current = taskId
  const [toasts, setToasts] = useState<Toast[]>([])
  const [systemNotes, setSystemNotes] = useState<SystemNote[]>([])
  const [simulate, setSimulate] = useState(true)

  const toast = useCallback((text: string, tone: Toast['tone'] = 'ok', action?: Toast['action']) => {
    const id = uid('toast')
    setToasts((ts) => [...ts.slice(-2), { id, text, tone, action }])
    setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), action ? 6000 : 3500)
  }, [])

  // The local API is running (npm run dev): data lives in data/store.json and Claude is real.
  const [live, setLive] = useState(false)
  const liveRef = useRef(live)
  liveRef.current = live

  // Sync with data/store.json. Each save is made on top of the version this tab last saw (`rev`), so a
  // tab with old data can never overwrite newer data: the server refuses and the tab adopts the newer data.
  const rev = useRef('')
  const fromServer = useRef<Data | null>(null) // the data object last loaded from or saved to the server
  const generation = useRef(0) // bumped whenever server data is adopted; queued saves from before are dropped
  const queue = useRef<Promise<void>>(Promise.resolve())
  const adopt = useCallback((d: Data | null, r: string) => {
    rev.current = r
    generation.current++
    const m = migrate(d ?? undefined)
    if (m) {
      fromServer.current = m
      dispatch({ type: 'reset', data: m })
    }
  }, [])

  // Load from the local API when it is there; the single-file build keeps localStorage only.
  useEffect(() => {
    let cancelled = false
    api.available().then(async (ok) => {
      if (!ok || cancelled) return
      const r = await api.load<Data>().catch(() => undefined)
      if (cancelled || !r) return
      adopt(r.data, r.rev)
      setLive(true)
    })
    return () => {
      cancelled = true
    }
  }, [adopt])

  // Coming back to the tab: pick up anything saved elsewhere in the meantime.
  useEffect(() => {
    if (!live) return
    const check = () => {
      if (document.visibilityState !== 'visible') return
      queue.current = queue.current.then(async () => {
        const r = await api.load<Data>().catch(() => undefined)
        if (r && r.rev !== rev.current) adopt(r.data, r.rev)
      })
    }
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [live, adopt])

  // Persist.
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    } catch {
      /* ignore */
    }
    if (!live || data === fromServer.current) return
    const gen = generation.current
    const t = setTimeout(() => {
      queue.current = queue.current.then(async () => {
        if (gen !== generation.current) return
        try {
          rev.current = await api.save(data, rev.current)
          fromServer.current = data
        } catch (e) {
          if (e instanceof StaleData) {
            adopt(e.data as Data | null, e.rev)
            toast('Loaded newer data saved in another tab or on disk. Your last change here was not saved.', 'warn')
          } else {
            toast('Couldn’t save to data/store.json', 'warn')
          }
        }
      })
    }, 400)
    return () => clearTimeout(t)
  }, [data, live]) // eslint-disable-line react-hooks/exhaustive-deps

  // Folders Claude has worked in: imported as projects, and offered by the folder picker.
  // Checked on load and every 2 minutes, so a folder you start Claude in shows up on its own.
  const [claudeFolders, setClaudeFolders] = useState<ClaudeProject[]>([])
  useEffect(() => {
    if (!live) return
    const sync = () =>
      api
        .claudeProjects()
        .then((found) => {
          setClaudeFolders(found)
          dispatch({ type: 'importProjects', found })
        })
        .catch(() => {})
    sync()
    const iv = setInterval(sync, 120_000)
    return () => clearInterval(iv)
  }, [live])

  // Follow real Claude sessions through ~/.claude.
  useEffect(() => {
    if (!live) return
    const iv = setInterval(async () => {
      // Waiting and in-review sessions too: you may answer them in Claude, and then they move on.
      const running = dataRef.current.tasks.filter((t) => t.session?.real && (t.status === 'in_progress' || t.status === 'waiting' || t.status === 'review'))
      if (!running.length) return
      const folderOf = (t: Task) => dataRef.current.projects.find((p) => p.id === t.projectId)?.folder
      const infos = await api.sessions(running.map((t) => ({ id: t.session!.id, mode: t.session!.mode, folder: folderOf(t), startedAt: t.session!.startedAt }))).catch(() => [])
      const n = Date.now()
      for (const info of infos) {
        const t = running.find((x) => x.session!.id === info.id)
        if (t) dispatch({ type: 'sessionSync', id: t.id, info, now: n })
      }
    }, 3000)
    return () => clearInterval(iv)
  }, [live])

  // Clock + simulated Claude sessions. In the real app this is the 15 s poll of ~/.claude and the repos.
  useEffect(() => {
    const iv = setInterval(() => {
      const n = Date.now()
      setNow(n)
      if (simulate) dispatch({ type: 'tick', now: n })
    }, 1000)
    return () => clearInterval(iv)
  }, [simulate])

  const dismissSystem = useCallback((id: string) => setSystemNotes((s) => s.filter((x) => x.id !== id)), [])
  const notify = useCallback(
    (title: string, body: string, taskId?: string) => {
      const id = uid('sys')
      setSystemNotes((s) => [...s.slice(-1), { id, title, body, taskId }])
      setTimeout(() => dismissSystem(id), 9000)
    },
    [dismissSystem],
  )

  // Notify when a Claude task starts waiting or finishes, and when PR checks finish.
  const prev = useRef<Map<string, Status>>(new Map())
  const prevChecks = useRef<Map<string, string>>(new Map())
  useEffect(() => {
    const before = prev.current
    const projectName = (id?: string) => data.projects.find((p) => p.id === id)?.name ?? ''
    if (before.size) {
      for (const t of data.tasks) {
        const was = before.get(t.id)
        if (!was || was === t.status || t.owner !== 'claude') continue
        if (t.status === 'waiting' && t.session?.question) {
          const q = t.session.question
          notify(`Claude needs you · ${projectName(t.projectId)}`, `${t.title}: “${q.slice(0, 110)}${q.length > 110 ? '…' : ''}”`, t.id)
        } else if (t.status === 'review' && was === 'in_progress') {
          toast(t.pr ? `Claude finished “${t.title}”. Pull request #${t.pr} is open.` : `Claude finished “${t.title}”. It is ready for review.`, 'info')
        }
      }
    }
    prev.current = new Map(data.tasks.map((t) => [t.id, t.status]))

    const checksBefore = prevChecks.current
    const nextChecks = new Map<string, string>()
    for (const [pid, g] of Object.entries(data.git)) {
      for (const p of g.prs) {
        const key = `${pid}#${p.number}`
        nextChecks.set(key, p.checks)
        if (checksBefore.get(key) === 'running' && p.checks === 'passing' && p.state === 'open') {
          notify(`Checks passed · ${projectName(pid)}`, `#${p.number} ${p.title} is ready to merge.`, p.taskId)
        }
      }
    }
    prevChecks.current = nextChecks
  }, [data.tasks, data.projects, data.git, toast, notify])

  const actions = useMemo(
    () => ({
      addProject(p: Omit<Project, 'id'>, git: GitState) {
        const project = { ...p, id: uid('p') }
        dispatch({ type: 'addProject', project, git })
        return project.id
      },
      updateProject(id: string, patch: Partial<Project>, git?: GitState) {
        dispatch({ type: 'updateProject', id, patch, git })
      },
      closeProject(id: string) {
        dispatch({ type: 'updateProject', id, patch: { closedAt: Date.now() } })
      },
      reopenProject(id: string) {
        dispatch({ type: 'updateProject', id, patch: { closedAt: undefined } })
      },
      deleteProject(id: string) {
        dispatch({ type: 'deleteProject', id })
      },
      initGit(projectId: string) {
        dispatch({ type: 'initGit', projectId, now: Date.now() })
      },
      addTask(t: Omit<Task, 'id' | 'createdAt' | 'updatedAt' | 'history'>, origin = 'Created') {
        const n = Date.now()
        const task: Task = { ...t, id: uid('t'), createdAt: n, updatedAt: n, history: [{ at: n, status: t.status, text: origin }] }
        dispatch({ type: 'addTask', task })
        return task.id
      },
      updateTask(id: string, patch: Partial<Task>) {
        dispatch({ type: 'updateTask', id, patch })
      },
      moveTask(id: string, status: Status) {
        dispatch({ type: 'moveTask', id, status, text: `Moved to ${STATUS_LABEL[status]}`, now: Date.now() })
      },
      deleteTask(id: string) {
        dispatch({ type: 'deleteTask', id })
      },
      /** Tell a notebook's assistant something. It files notes, or asks when something is missing. */
      notebookSend(id: string, text: string) {
        const nb0 = dataRef.current.notebooks.find((n) => n.id === id)
        if (!nb0 || !text.trim()) return
        const n = Date.now()
        const cycle = cycleEnd(n, nb0.dueWeekday)
        dispatch({ type: 'nbSend', id, text: text.trim(), now: n, cycle, sessionId: crypto.randomUUID() })
        window.setTimeout(() => {
          const nb = dataRef.current.notebooks.find((x) => x.id === id)
          if (!nb?.chat) return
          const pending = nb.chat.cycle === cycle ? (nb.chat.pending ?? []) : []
          const turn = agentTurn(text, nb.clients, pending)
          const at = Date.now()
          const entries: NotebookEntry[] = turn.add.map((x) => ({ id: uid('ne'), clientId: x.clientId, text: x.text, raw: x.raw, at, cycle }))
          dispatch({ type: 'nbReply', id, text: turn.reply, now: at, entries, pending: turn.pending })
        }, 900 + Math.random() * 900)
      },
      updateNotebook(id: string, patch: Partial<Notebook>) {
        dispatch({ type: 'nbUpdate', id, patch })
      },
      updateEntry(id: string, entryId: string, patch: Partial<NotebookEntry>) {
        dispatch({ type: 'nbEntries', id, fn: (es) => es.map((e) => (e.id === entryId ? { ...e, ...patch } : e)) })
      },
      deleteEntries(id: string, entryIds: string[]) {
        dispatch({ type: 'nbEntries', id, fn: (es) => es.filter((e) => !entryIds.includes(e.id)) })
      },
      restoreEntries(id: string, entries: NotebookEntry[]) {
        dispatch({ type: 'nbEntries', id, fn: (es) => [...es.filter((e) => !entries.some((x) => x.id === e.id)), ...entries] })
      },
      /** Drop a task into a column between two neighbours (ids of the cards above and below it). */
      placeTask(id: string, status: Status, prevId?: string, nextId?: string) {
        dispatch({ type: 'placeTask', id, status, prevId, nextId, now: Date.now() })
      },
      /** Send a message in a task's conversation with Claude, starting the conversation if needed. */
      sendChat(id: string, text: string) {
        const n = Date.now()
        const before = dataRef.current.tasks.find((x) => x.id === id)
        const sessionId = before?.chat?.sessionId ?? crypto.randomUUID()
        dispatch({ type: 'chatSend', id, text: text.trim(), now: n, sessionId })
        if (liveRef.current) {
          // The session exists on disk once Claude has answered at least once.
          const resume = !!before?.chat?.messages.some((m) => m.role === 'claude' && !m.text.startsWith('⚠'))
          api
            .chat(sessionId, text.trim(), resume)
            .then((r) => r.text)
            .catch((e: Error) => `⚠ Claude couldn’t answer: ${e.message}`)
            .then((reply) => {
              dispatch({ type: 'chatReply', id, text: reply, now: Date.now() })
              const t = dataRef.current.tasks.find((x) => x.id === id)
              if (taskIdRef.current !== id && t) toast(`Claude replied about “${t.title}”`, 'info', { label: 'Open', run: () => openTask(id) })
            })
          return
        }
        window.setTimeout(() => {
          const t = dataRef.current.tasks.find((x) => x.id === id)
          if (!t?.chat) return
          dispatch({ type: 'chatReply', id, text: simulateReply(t, t.chat.messages), now: Date.now() })
          if (taskIdRef.current !== id) toast(`Claude replied about “${t.title}”`, 'info', { label: 'Open', run: () => openTask(id) })
        }, 1400 + Math.random() * 1400)
      },
      /** `projectId` is for a task created in this same event, before it reaches dataRef. */
      startClaude(id: string, opts: RunOptions, projectId?: string) {
        const real = liveRef.current
        const sessionId = crypto.randomUUID()
        dispatch({ type: 'startClaude', id, opts, now: Date.now(), sessionId, real })
        if (!real) return
        const t = dataRef.current.tasks.find((x) => x.id === id)
        const folder = dataRef.current.projects.find((p) => p.id === (projectId ?? t?.projectId))?.folder
        api.run(sessionId, folder, opts.prompt, opts.mode).catch((e: Error) => {
          dispatch({ type: 'sessionSync', id, info: { id: sessionId, state: 'error', error: e.message }, now: Date.now() })
          toast(`Couldn’t start Claude: ${e.message}`, 'warn')
        })
      },
      reply(id: string, text: string) {
        const t = dataRef.current.tasks.find((x) => x.id === id)
        // The desktop app owns its session; answering from here would run a second Claude on it.
        if (t?.session?.real && t.session.mode === 'desktop') {
          toast('Answer Claude in the desktop app. This card follows along.', 'info')
          return
        }
        dispatch({ type: 'reply', id, text, now: Date.now() })
        if (!liveRef.current || !t?.session?.real) return
        const folder = dataRef.current.projects.find((p) => p.id === t.projectId)?.folder
        api.reply(t.session.id, folder, text).catch((e: Error) => {
          dispatch({ type: 'sessionSync', id, info: { id: t.session!.id, state: 'error', error: e.message }, now: Date.now() })
          toast(`Couldn’t send your reply: ${e.message}`, 'warn')
        })
      },
      /**
       * One click from a task to a Claude conversation: the desktop app opens with the task as the
       * prompt, in the project folder, on the current branch. Branch, worktree and PR options live
       * behind "More options" (the Run dialog). Pass `task` for one created in this same event.
       */
      startInClaude(id: string, task?: { title: string; description: string; projectId?: string }) {
        const t = task ?? dataRef.current.tasks.find((x) => x.id === id)
        if (!t) return
        const project = dataRef.current.projects.find((p) => p.id === t.projectId)
        if (!project?.folder) {
          toast(project ? `${project.name} has no folder yet. Choose one in the Context tab.` : 'Only tasks in a project can start a Claude conversation.', 'warn')
          return
        }
        actions.startClaude(id, { prompt: taskPrompt(t.title, t.description), mode: 'desktop', worktree: false, openPr: false }, t.projectId)
        toast(liveRef.current ? 'Opening Claude desktop with this task. Press send there.' : 'Claude started on this task (simulated).', 'info')
      },
      /** "Open conversation" / "Respond": the desktop app at that conversation, or the task drawer. */
      openConversation(id: string) {
        const session = dataRef.current.tasks.find((x) => x.id === id)?.session
        if (liveRef.current && session?.real && session.mode === 'desktop') actions.openInClaude(id)
        else openTask(id)
      },
      /** "Open in Claude": show the task's session in the Claude desktop app. */
      openInClaude(id: string) {
        const session = dataRef.current.tasks.find((x) => x.id === id)?.session
        if (!session) return
        if (!liveRef.current || !session.real) {
          toast(`Opening session ${session.id.slice(0, 8)}… in Claude (simulated)`, 'info')
          return
        }
        api
          .open(session.id)
          .then((r) => toast(r.via === 'thread' ? 'Opened in Claude desktop' : 'Opened in Claude desktop as a copy of this session', 'info'))
          .catch((e: Error) => toast(`Couldn’t open it in Claude: ${e.message}`, 'warn'))
      },
      markViewed(id: string) {
        dispatch({ type: 'viewed', id })
      },
      createPr(taskId: string) {
        dispatch({ type: 'createPr', taskId, now: Date.now() })
      },
      mergePr(projectId: string, number: number) {
        dispatch({ type: 'mergePr', projectId, number, now: Date.now() })
      },
      closePr(projectId: string, number: number) {
        dispatch({ type: 'closePr', projectId, number, now: Date.now() })
      },
      fixChecks(taskId: string) {
        dispatch({ type: 'fixChecks', taskId, now: Date.now() })
      },
      resetDemo() {
        dispatch({ type: 'reset', data: freshData() })
        prev.current = new Map()
        prevChecks.current = new Map()
      },
    }),
    [],
  )

  // Closed projects and their tasks stay in the data but drop out of lists, counts and pickers.
  const activeProjects = useMemo(() => data.projects.filter((p) => !p.closedAt), [data.projects])
  const closedProjects = useMemo(() => data.projects.filter((p) => p.closedAt).sort((a, b) => b.closedAt! - a.closedAt!), [data.projects])
  const activeTasks = useMemo(() => {
    const open = new Set(activeProjects.map((p) => p.id))
    // General tasks (no project) are always active.
    return data.tasks.filter((t) => !t.projectId || open.has(t.projectId))
  }, [data.tasks, activeProjects])

  return {
    ...data,
    activeProjects,
    closedProjects,
    activeTasks,
    meetings,
    now,
    view,
    setView,
    dialog,
    setDialog,
    taskId,
    openTask,
    toasts,
    toast,
    systemNotes,
    dismissSystem,
    simulate,
    setSimulate,
    live,
    claudeFolders,
    folderName,
    ...actions,
  }
}

export type Store = ReturnType<typeof useStoreValue>
const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const value = useStoreValue()
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore outside StoreProvider')
  return s
}
