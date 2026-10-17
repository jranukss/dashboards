import type { ClaudeSession, GitState, Meeting, Notebook, NotebookEntry, Project, Task } from './types'
import { cycleEnd, cycleStart, previousCycle } from '../lib/cycle'
import { DAY, HOUR, MIN, todayISO } from '../lib/util'

export const PROJECT_COLORS = ['#2B59D9', '#7A4FD6', '#1C8A57', '#E07A12', '#C2417A', '#0E8A9A']

/**
 * Prototype build only (`vite build --mode single`): a snapshot of the folders Claude has worked in on
 * this machine, taken from the local API (`GET /api/claude-projects` → data/claude-projects.json).
 * The prototype can't read ~/.claude itself, so it starts from this snapshot instead of made-up projects.
 */
declare const __CLAUDE_PROJECTS__: { folder: string; name: string; isRepo: boolean; branch?: string; claudeMd?: string; lastActivityAt: number }[] | undefined
const SNAPSHOT = typeof __CLAUDE_PROJECTS__ !== 'undefined' ? __CLAUDE_PROJECTS__ : undefined
/** The example tasks hang off these ids; real projects take them over in this order (dashboards first). */
const SLOTS = ['p_dash', 'p_portal', 'p_site', 'p_personal']

function realProjects(): (Project & { isRepo: boolean; branch?: string; lastActivityAt: number })[] | undefined {
  if (!SNAPSHOT?.length) return undefined
  const ordered = [...SNAPSHOT].sort((a, b) => Number(b.name === 'dashboards') - Number(a.name === 'dashboards') || Number(b.isRepo) - Number(a.isRepo))
  return ordered.map((p, i) => ({
    id: SLOTS[i] ?? `p_real${i}`,
    name: p.name,
    color: PROJECT_COLORS[i % PROJECT_COLORS.length],
    folder: p.folder,
    claudeMd: p.claudeMd,
    isRepo: p.isRepo,
    branch: p.branch,
    lastActivityAt: p.lastActivityAt,
  }))
}

export function seedProjects(): Project[] {
  const real = realProjects()
  if (real) return real.map(({ id, name, color, folder, claudeMd }) => ({ id, name, color, folder, claudeMd }))
  return [
    {
      id: 'p_dash', name: 'Dashboards', color: '#2B59D9', folder: 'C:\\Users\\Juan Ramirez\\Documents\\dashboards',
      claudeMd: [
        '# Dashboards',
        '',
        'Command Center: a local dashboard for my projects, Claude sessions and meetings.',
        '',
        '## How to work here',
        '- Read SPEC.md before changing anything. Keep it up to date when behavior changes.',
        '- Stack: React + Vite + Tailwind v4 + TypeScript. Run `npm run build` before saying you are done.',
        '- Plain, friendly UI copy. No jargon in labels.',
        '',
        "## Don't",
        '- Never write to ~/.claude. It is read-only for this app.',
        '- No 3D.',
      ].join('\n'),
    },
    {
      id: 'p_portal', name: 'Client Portal', color: '#7A4FD6', folder: 'C:\\Users\\Juan Ramirez\\code\\client-portal',
      claudeMd: [
        '# Client Portal',
        '',
        'Customer portal for invoices and account settings. Next.js + Postgres.',
        '',
        '## How to work here',
        '- The client wants SSO before the redesign.',
        '- Run `npm test` and `npm run lint` before opening a pull request.',
        '- See docs/architecture.md for how billing data flows.',
        '',
        "## Don't",
        '- Do not change the public API without asking first.',
      ].join('\n'),
    },
    { id: 'p_site', name: 'Marketing Site', color: '#1C8A57', folder: 'C:\\Users\\Juan Ramirez\\code\\marketing' },
    { id: 'p_personal', name: 'Personal', color: '#E07A12', folder: 'C:\\Users\\Juan Ramirez\\Documents\\personal' },
  ]
}

function session(now: number, s: Partial<ClaudeSession>): ClaudeSession {
  return {
    id: Math.random().toString(16).slice(2, 10) + Math.random().toString(16).slice(2, 6),
    branch: 'main',
    openPr: true,
    model: 'Opus 5.5',
    mode: 'terminal',
    prompt: '',
    activity: 'Reading the codebase',
    startedAt: now - 20 * MIN,
    lastActivityAt: now - MIN,
    asked: 0,
    turns: 12,
    transcriptKb: 180,
    ...s,
  }
}

export function seedTasks(now = Date.now()): Task[] {
  const t = (
    id: string,
    projectId: string | undefined,
    title: string,
    status: Task['status'],
    owner: Task['owner'],
    extra: Partial<Task> = {},
  ): Task => ({
    id,
    projectId,
    title,
    description: '',
    status,
    owner,
    createdAt: now - 2 * DAY,
    updatedAt: now - HOUR,
    history: [{ at: now - 2 * DAY, status: 'pending', text: 'Created' }],
    ...extra,
  })

  return [
    // Dashboards
    t('t1', 'p_dash', 'Monday reminder for weekly sync notes', 'pending', 'claude', {
      priority: 'high', due: todayISO(3),
      description: 'On Monday morning, remind me that the weekly sync notes are due Tuesday, and list clients with nothing this week.',
    }),
    t('t2', 'p_dash', 'Pick a name for the app', 'done', 'you', { updatedAt: now - 3 * HOUR }),
    t('t3', 'p_dash', 'Notebook for 1:1 notes', 'pending', 'claude', {
      due: todayISO(6),
      description: 'A second notebook for 1:1s with my manager, every other Thursday.',
    }),
    t('t4', 'p_dash', 'Kanban drag and drop', 'in_progress', 'claude', {
      description: 'Let me drag my own tasks between columns on the project board.',
      session: session(now, { branch: 'feat/board-dnd', worktree: 'C:\\Users\\Juan Ramirez\\Documents\\dashboards-wt\\board-dnd', activity: 'Editing Board.tsx', startedAt: now - 24 * MIN, turnEndsAt: now + 40_000, asked: 1, turns: 31, transcriptKb: 296 }),
      history: [
        { at: now - DAY, status: 'pending', text: 'Created' },
        { at: now - 24 * MIN, status: 'in_progress', text: 'Started with Run task with Claude' },
      ],
    }),
    t('t5', 'p_dash', 'Read Claude session status from ~/.claude', 'in_progress', 'claude', {
      description: 'Detect running, waiting and finished sessions from transcripts and live process files.',
      session: session(now, { branch: 'feat/session-scan', activity: 'Running tests', startedAt: now - 9 * MIN, turnEndsAt: now + 22_000, turns: 14, transcriptKb: 140 }),
      history: [
        { at: now - DAY, status: 'pending', text: 'Created' },
        { at: now - 9 * MIN, status: 'in_progress', text: 'Started with Run task with Claude' },
      ],
    }),
    t('t6', 'p_dash', 'Wire Google Calendar through the connector', 'waiting', 'claude', {
      priority: 'high', due: todayISO(3),
      description: 'The server calls claude -p with only the calendar tools allowed, caches today\'s events in data/, and refreshes them every 10 minutes.',
      session: session(now, {
        branch: 'feat/calendar', activity: 'Waiting for your answer', startedAt: now - 33 * MIN, lastActivityAt: now - 12 * MIN, asked: 1, turns: 38, transcriptKb: 412,
        question: 'The connector call works and returns JSON in about 10 s. Should cached meetings expire after 10 or 30 minutes? A shorter window means more Claude calls during the day.',
      }),
      history: [
        { at: now - 44 * MIN, status: 'pending', text: 'Created from the command bar' },
        { at: now - 33 * MIN, status: 'in_progress', text: 'Started with Run task with Claude' },
        { at: now - 12 * MIN, status: 'waiting', text: 'Claude finished its turn with a question' },
      ],
    }),
    t('t7', 'p_dash', 'Local JSON task store', 'review', 'claude', {
      pr: 41,
      session: session(now, { branch: 'feat/store', activity: 'Finished', startedAt: now - 2 * HOUR, lastActivityAt: now - HOUR, turns: 22, transcriptKb: 230 }),
      history: [
        { at: now - 3 * HOUR, status: 'pending', text: 'Created' },
        { at: now - 2 * HOUR, status: 'in_progress', text: 'Started with Run task with Claude' },
        { at: now - HOUR, status: 'review', text: 'Claude finished and opened pull request #41' },
      ],
    }),
    t('t8', 'p_dash', 'Review the mockups', 'review', 'you', { due: todayISO(0) }),
    t('t9', 'p_dash', 'Write SPEC.md', 'done', 'claude', { updatedAt: now - 5 * HOUR }),
    t('t10', 'p_dash', 'Test calendar connector from the CLI', 'done', 'claude', { updatedAt: now - 4 * HOUR }),

    // Client Portal
    t('t11', 'p_portal', 'Migrate auth to OAuth 2.1', 'waiting', 'claude', {
      priority: 'high',
      description: 'Replace the custom token flow with OAuth 2.1 + PKCE.',
      session: session(now, {
        branch: 'feat/oauth21', activity: 'Waiting for your answer', startedAt: now - 2 * HOUR, lastActivityAt: now - HOUR, asked: 1, turns: 46, transcriptKb: 520,
        question: 'I found two token stores: the Redis session store and the tokens table in Postgres. Which one should be kept after the migration?',
      }),
      history: [
        { at: now - 3 * HOUR, status: 'pending', text: 'Created' },
        { at: now - 2 * HOUR, status: 'in_progress', text: 'Started with Run task with Claude' },
        { at: now - HOUR, status: 'waiting', text: 'Claude finished its turn with a question' },
      ],
    }),
    t('t12', 'p_portal', 'Fix flaky checkout test', 'in_progress', 'claude', {
      due: todayISO(0),
      description: 'checkout.spec fails about 1 in 5 runs on CI only.',
      session: session(now, { branch: 'fix/checkout-flake', activity: 'Reading CI logs', startedAt: now - 15 * MIN, turnEndsAt: now + 55_000, turns: 9, transcriptKb: 96 }),
      history: [
        { at: now - DAY, status: 'pending', text: 'Created' },
        { at: now - 15 * MIN, status: 'in_progress', text: 'Started with Run task with Claude' },
      ],
    }),
    t('t13', 'p_portal', 'Fix login redirect', 'pending', 'claude', {
      due: todayISO(-1),
      description: 'After login, users land on /home instead of the page they came from.',
    }),
    t('t14', 'p_portal', 'Invoice export as CSV', 'review', 'claude', {
      pr: 87,
      session: session(now, { branch: 'feat/invoice-csv', activity: 'Finished', startedAt: now - 5 * HOUR, lastActivityAt: now - 3 * HOUR, turns: 27, transcriptKb: 260 }),
      history: [
        { at: now - DAY, status: 'pending', text: 'Created' },
        { at: now - 5 * HOUR, status: 'in_progress', text: 'Started in the background' },
        { at: now - 3 * HOUR, status: 'review', text: 'Claude finished and opened pull request #87' },
      ],
    }),
    t('t15', 'p_portal', 'Send staging credentials to the client', 'pending', 'you', { due: todayISO(1) }),
    t('t16', 'p_portal', 'SSO requirements call notes', 'done', 'you'),

    // Marketing Site
    t('t17', 'p_site', 'New pricing page copy', 'pending', 'you', { due: todayISO(5) }),
    t('t18', 'p_site', 'Compress hero images', 'review', 'claude', {
      pr: 12,
      session: session(now, { branch: 'perf/hero-images', activity: 'Finished', startedAt: now - 6 * HOUR, lastActivityAt: now - 4 * HOUR, turns: 15, transcriptKb: 120 }),
      history: [
        { at: now - DAY, status: 'pending', text: 'Created' },
        { at: now - 6 * HOUR, status: 'in_progress', text: 'Started in a new terminal' },
        { at: now - 4 * HOUR, status: 'review', text: 'Claude finished and opened pull request #12' },
      ],
    }),
    t('t19', 'p_site', 'Launch checklist', 'done', 'you'),

    // Personal
    t('t20', 'p_personal', 'Renew passport', 'pending', 'you', { due: todayISO(10), priority: 'medium' }),
    t('t21', 'p_personal', 'Read Claude Code hooks docs', 'pending', 'you', { due: todayISO(-3) }),
    // General tasks: not part of any project
    t('g1', undefined, 'Give Kevin feedback about undocumented Jira tickets', 'pending', 'you', {
      due: todayISO(1), priority: 'medium',
      description: 'Several tickets this sprint were closed with no description or acceptance criteria.',
    }),
    t('g2', undefined, 'Help Steven understand how the Agent SDK works', 'in_progress', 'you', {
      due: todayISO(4),
      history: [
        { at: now - 2 * DAY, status: 'pending', text: 'Created' },
        { at: now - 2 * DAY + 5 * MIN, status: 'pending', text: 'Started a conversation with Claude' },
        { at: now - 2 * DAY + 20 * MIN, status: 'in_progress', text: 'Moved to In progress' },
      ],
      updatedAt: now - 2 * DAY + 12 * MIN,
      chat: {
        sessionId: '5c1e7a2b-9d40-4f6e-a8b3-2e71c0d9f413',
        startedAt: now - 2 * DAY + 5 * MIN,
        messages: [
          { role: 'you', at: now - 2 * DAY + 5 * MIN, text: 'Help me with this: Help Steven understand how the Agent SDK works\n\nHe knows Python well but has never used Claude Code.' },
          { role: 'claude', at: now - 2 * DAY + 6 * MIN, text: 'Since he knows Python, start from code, not concepts:\n\n1. The one-liner: the Agent SDK is the same agent loop that powers Claude Code, as a library. You give it a prompt and tools; it plans, calls tools and loops until done.\n2. Run the smallest example together: `query(prompt=...)` and print the messages as they stream.\n3. Add one custom tool (a Python function) and watch Claude decide to call it.\n4. Then permissions and hooks: how to stop it from doing things you did not allow.\n\nWant a 30-minute session outline?' },
          { role: 'you', at: now - 2 * DAY + 10 * MIN, text: 'Yes, 30 minutes. He learns best by doing.' },
          { role: 'claude', at: now - 2 * DAY + 12 * MIN, text: '**30-minute hands-on session**\n\n- 0–5: The one-liner, and what "agent loop" means. No slides.\n- 5–15: He types the minimal example himself and runs it. Change the prompt twice.\n- 15–25: He adds a custom tool that reads a CSV, and asks a question about it.\n- 25–30: Show allowed tools and a hook that blocks a command. Give him a take-home: add a second tool.\n\nI can write the starter file he types from, if you like.' },
        ],
      },
    }),
  ]
}

/** Today's meetings, placed around the current time so the countdown is live. In the real app these come from Google Calendar. */
export function seedMeetings(now = Date.now()): Meeting[] {
  const at = (minFromNow: number) => Math.round((now + minFromNow * MIN) / (5 * MIN)) * 5 * MIN
  const m = (id: string, title: string, start: number, len: number, extra: Partial<Meeting> = {}): Meeting => ({
    id, title, start, end: start + len * MIN, attendees: 4, location: 'Google Meet', joinUrl: 'https://meet.google.com/', ...extra,
  })
  const next = at(25)
  return [
    m('m0', 'Standup', at(-90), 15, { attendees: 6 }),
    m('m1', 'Client Portal sync', next, 30, { projectId: 'p_portal' }),
    m('m2', 'Design review — Marketing site', next + 3 * HOUR, 30, { projectId: 'p_site', attendees: 3 }),
    m('m3', '1:1 with [Manager]', next + 5.5 * HOUR, 30, { attendees: 2 }),
    m('m4', 'Sprint planning', next + 7 * HOUR, 60, { location: 'Room 2B', joinUrl: undefined, attendees: 8, projectId: 'p_dash' }),
  ]
}

/** Git state per project folder. In the real app this comes from `git` and `gh` run in each folder. */
export function seedGit(now = Date.now()): Record<string, GitState> {
  const c = (message: string, agoMin: number, branch = 'main', author: 'you' | 'claude' = 'you') => ({ sha: Math.random().toString(16).slice(2, 9), message, at: now - agoMin * MIN, branch, author })
  const git: Record<string, GitState> = {
    p_dash: {
      isRepo: true, defaultBranch: 'main', currentBranch: 'main', remote: 'github.com/juanramirez/dashboards', dirtyFiles: 1,
      contextFiles: ['CLAUDE.md', 'SPEC.md', 'README.md', 'package.json'],
      branches: [
        { name: 'main', ahead: 0, behind: 0, updatedAt: now - 3 * HOUR },
        { name: 'feat/board-dnd', taskId: 't4', ahead: 3, behind: 0, updatedAt: now - MIN, worktree: 'C:\\Users\\Juan Ramirez\\Documents\\dashboards-wt\\board-dnd' },
        { name: 'feat/session-scan', taskId: 't5', ahead: 1, behind: 0, updatedAt: now - 2 * MIN },
        { name: 'feat/calendar', taskId: 't6', ahead: 2, behind: 1, updatedAt: now - 12 * MIN },
        { name: 'feat/store', taskId: 't7', ahead: 4, behind: 0, updatedAt: now - HOUR },
      ],
      prs: [
        { number: 41, title: 'Local JSON task store', branch: 'feat/store', base: 'main', taskId: 't7', state: 'open', checks: 'passing', review: 'pending', createdAt: now - HOUR, updatedAt: now - 50 * MIN, additions: 214, deletions: 18, files: 6 },
        { number: 38, title: 'Command Center mockups and spec', branch: 'docs/spec', base: 'main', state: 'merged', checks: 'passing', review: 'approved', createdAt: now - 6 * HOUR, updatedAt: now - 3 * HOUR, additions: 412, deletions: 0, files: 3 },
      ],
      commits: [
        c('Merge pull request #38 from docs/spec', 180),
        c('Add SPEC.md', 300, 'main', 'claude'),
        c('Scaffold React + Vite app', 320, 'main', 'claude'),
        c('Initial commit', 2 * 24 * 60),
      ],
    },
    p_portal: {
      isRepo: true, defaultBranch: 'main', currentBranch: 'main', remote: 'github.com/juanramirez/client-portal', dirtyFiles: 0,
      contextFiles: ['CLAUDE.md', 'README.md', 'package.json', 'docs/architecture.md'],
      branches: [
        { name: 'main', ahead: 0, behind: 0, updatedAt: now - 2 * HOUR },
        { name: 'feat/oauth21', taskId: 't11', ahead: 6, behind: 2, updatedAt: now - HOUR },
        { name: 'fix/checkout-flake', taskId: 't12', ahead: 1, behind: 0, updatedAt: now - 3 * MIN },
        { name: 'feat/invoice-csv', taskId: 't14', ahead: 5, behind: 0, updatedAt: now - 3 * HOUR },
      ],
      prs: [
        { number: 87, title: 'Invoice export as CSV', branch: 'feat/invoice-csv', base: 'main', taskId: 't14', state: 'open', checks: 'passing', review: 'approved', createdAt: now - 3 * HOUR, updatedAt: now - 2 * HOUR, additions: 168, deletions: 22, files: 5 },
        { number: 85, title: 'Upgrade Next.js', branch: 'chore/next-upgrade', base: 'main', state: 'merged', checks: 'passing', review: 'approved', createdAt: now - 2 * DAY, updatedAt: now - DAY, additions: 40, deletions: 38, files: 4 },
      ],
      commits: [
        c('Merge pull request #85 from chore/next-upgrade', 24 * 60),
        c('Fix invoice totals rounding', 26 * 60),
        c('Add account settings page', 3 * 24 * 60, 'main', 'claude'),
      ],
    },
    p_site: {
      isRepo: true, defaultBranch: 'main', currentBranch: 'main', remote: 'github.com/juanramirez/marketing', dirtyFiles: 3,
      contextFiles: ['README.md', 'package.json'],
      branches: [
        { name: 'main', ahead: 0, behind: 0, updatedAt: now - DAY },
        { name: 'perf/hero-images', taskId: 't18', ahead: 2, behind: 0, updatedAt: now - 4 * HOUR },
      ],
      prs: [
        { number: 12, title: 'Compress hero images', branch: 'perf/hero-images', base: 'main', taskId: 't18', state: 'open', checks: 'failing', review: 'pending', createdAt: now - 4 * HOUR, updatedAt: now - 4 * HOUR, additions: 12, deletions: 3, files: 9 },
      ],
      commits: [c('Launch checklist done', 24 * 60), c('New footer', 2 * 24 * 60)],
    },
    p_personal: { isRepo: false, defaultBranch: '', currentBranch: '', dirtyFiles: 0, contextFiles: ['todo.md', 'README.md'], branches: [], prs: [], commits: [] },
  }
  // Prototype snapshot: real projects past the four example slots start with their real Git basics.
  for (const p of realProjects() ?? []) {
    if (git[p.id]) {
      // Keep the example branches and PRs the example tasks point at, but not a made-up remote.
      git[p.id] = { ...git[p.id], remote: undefined }
      continue
    }
    git[p.id] = {
      isRepo: p.isRepo, defaultBranch: p.isRepo ? 'main' : '', currentBranch: p.branch ?? '', dirtyFiles: 0,
      contextFiles: p.claudeMd !== undefined ? ['CLAUDE.md'] : [],
      branches: p.branch ? [{ name: p.branch, ahead: 0, behind: 0, updatedAt: p.lastActivityAt }] : [], prs: [], commits: [],
    }
  }
  return git
}

export const DEFAULT_SYNC_INSTRUCTIONS = `# Weekly sync notes assistant

You help me keep my weekly sync notes about my clients. A week runs Wednesday to Tuesday, and the report is due Tuesday.

## How to file notes
- Split what I say into short notes, one fact per note, and file each under the right client.
- Fix grammar and spelling. Keep my meaning and don't add facts I didn't say.
- Write in plain past or present tense, e.g. "Signed the renewal for two more years."
- File what is clear right away.

## When something is missing
- If you can't tell which client a note is about, ask me in one short question and list the clients.
- If a key detail is missing (a date, a number, who decided), ask before filing that note.
- If I name a client that isn't in the list, ask whether to add it.
`

export function seedNotebooks(now = Date.now()): Notebook[] {
  const due = 2 // Tuesday
  const end = cycleEnd(now, due)
  const start = new Date(cycleStart(end) + 'T09:30:00').getTime()
  const prev = previousCycle(end)
  const prev2 = previousCycle(prev)
  const at = (cycle: string, dayOffset: number, hour: number) => new Date(cycleStart(cycle) + 'T00:00:00').getTime() + dayOffset * DAY + hour * HOUR
  const e = (id: string, clientId: string, text: string, cycle: string, t: number, raw?: string): NotebookEntry => ({ id, clientId, text, cycle, at: t, raw })
  const recent = Math.max(start, now - 2 * HOUR)
  return [
    {
      id: 'nb_sync',
      name: 'Weekly sync notes',
      dueWeekday: due,
      instructions: DEFAULT_SYNC_INSTRUCTIONS,
      clients: [
        { id: 'c_acme', name: 'Acme Corp' },
        { id: 'c_globex', name: 'Globex' },
        { id: 'c_initech', name: 'Initech' },
        { id: 'c_umbrella', name: 'Umbrella Health' },
      ],
      entries: [
        e('ne1', 'c_globex', 'Signed the renewal for two more years.', end, start, 'globex finaly signed the renewal for 2 more years'),
        e('ne2', 'c_initech', 'Q4 kickoff moved to November, pending their legal review.', end, start + 2 * HOUR, 'initech pushed q4 kickoff to nov, waiting on there legal'),
        e('ne3', 'c_acme', 'Requires a new authentication method on the system: SSO with Okta.', end, recent, 'we need new auth on the system, sso with okta'),
        // last week
        e('ne4', 'c_acme', 'Invoice export shipped to production.', prev, at(prev, 1, 11)),
        e('ne5', 'c_acme', 'Reported slow page loads on the billing dashboard. Investigating.', prev, at(prev, 2, 15)),
        e('ne6', 'c_globex', 'Asked for a quote to add 40 more seats.', prev, at(prev, 3, 10)),
        e('ne7', 'c_umbrella', 'Security review passed. Go-live set for November 3.', prev, at(prev, 5, 16)),
        e('ne8', 'c_initech', 'New point of contact: Dana Ruiz replaces Mark as project lead.', prev, at(prev, 6, 9)),
        // two weeks ago
        e('ne9', 'c_acme', 'Kickoff for the billing redesign. Agreed on a six-week timeline.', prev2, at(prev2, 0, 14)),
        e('ne10', 'c_umbrella', 'Sent the security questionnaire back.', prev2, at(prev2, 2, 12)),
        e('ne11', 'c_globex', 'Renewal call scheduled; they want a two-year term.', prev2, at(prev2, 4, 15)),
      ],
      chat: {
        cycle: end,
        sessionId: '9f3b6c1e-2a47-4d8e-b5c0-71e4a9d2c608',
        messages: [
          { role: 'you', at: recent - 3 * 60_000, text: 'we need new auth on the system, sso with okta' },
          { role: 'claude', at: recent - 2 * 60_000, text: 'Which client is the SSO with Okta requirement for: Acme Corp, Globex, Initech or Umbrella Health?' },
          { role: 'you', at: recent - 60_000, text: 'acme' },
          { role: 'claude', at: recent, text: 'Filed under Acme Corp.', filed: ['ne3'] },
        ],
      },
    },
  ]
}
