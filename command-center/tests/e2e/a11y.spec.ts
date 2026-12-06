import { copyFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import axe from 'axe-core'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { realPageAxe } from './axe.ts'
import { readyForAxe } from './ready-for-axe.ts'
import { startFixtureServer } from '../fixture-server.ts'
import { appendLines, findTranscript, lastEntry, REPLIES, transcriptWriter } from '../fixtures/claude-lines.mjs'

// Every page and the /__ds gallery, in light and dark, with no axe violations. Later tickets add their routes here.
const routes = ['/__ds', '/', '/notebooks/weekly-sync', '/general', '/settings']

for (const route of routes) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`T03.01 a11y ${route} in ${colorScheme} has no axe violations`, async ({ page }) => {
      test.slow(route === '/__ds')
      await readyForAxe(page, colorScheme, async () => {
        // Keep tests away from the prototype's API, which reads ~/.claude and writes data/ (R-Q-3).
        await page.route('**/api/**', (r) => r.abort())
        await page.goto(route)
      })
      // The gallery shows each panel in several states, so one landmark name repeats there; a real page has each once (T13.02 checks that).
      // With the API refused, a real page shows the unreachable banner (T04.03), so axe also checks it.
      if (route === '/') await expect(page.getByRole('alert')).toContainText("Can't reach Command Center's server.")
      // The one place a rule is disabled outside ds-*.spec.ts: /__ds repeats each panel in several states on one page, so landmark-unique cannot hold there.
      const results = await (route === '/__ds' ? new AxeBuilder({ page }).disableRules(['landmark-unique']) : realPageAxe(page)).analyze()
      expect(results.violations).toEqual([])
    })
  }
}

// The New project dialog, open over Home. The API is refused (so Create project is disabled, as it is while the server is down) apart from the folder check.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`T05.03 a11y / with the New project dialog open in ${colorScheme} has no axe violations`, async ({ page }) => {
    await readyForAxe(page, colorScheme, async () => {
      await page.route('**/api/**', (r) => r.abort())
      await page.goto('/')
    })
    await page.getByRole('button', { name: 'New project' }).click()
    await expect(page.getByRole('dialog', { name: 'New project' })).toBeVisible()
    // The folder error is the state a mistake in the markup would show up in; the check is answered here.
    await page.route('**/api/folders/check', (r) => r.fulfill({ json: { ok: false, reason: 'missing' } }))
    const folder = page.getByRole('textbox', { name: 'Folder' })
    await folder.fill('C:/nope')
    await folder.press('Tab')
    await expect(page.getByRole('alert').filter({ hasText: "That folder isn't on this machine" })).toBeVisible()
    const results = await realPageAxe(page).analyze()
    expect(results.violations).toEqual([])
  })
}

// The Add task dialog, open over Home. The API is refused, so Add task is disabled as it is while the server is down.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`T06.01 a11y / with the Add task dialog open in ${colorScheme} has no axe violations`, async ({ page }) => {
    await readyForAxe(page, colorScheme, async () => {
      await page.route('**/api/**', (r) => r.abort())
      await page.goto('/')
    })
    await page.getByRole('main').getByRole('button', { name: 'Add task' }).click()
    const dialog = page.getByRole('dialog', { name: 'Add task' })
    await expect(dialog).toBeVisible()
    const results = await realPageAxe(page).analyze()
    expect(results.violations).toEqual([])
  })
}

// T05.11: the same dialog at 360 px (a bottom sheet) with suggestions listed.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`T05.11 a11y / with the New project dialog open at 360 px in ${colorScheme} has no axe violations`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await readyForAxe(page, colorScheme, async () => {
      await page.route('**/api/**', (r) => r.abort())
      await page.route('**/api/folders/suggestions', (r) => r.fulfill({ json: [{ folder: 'C:/work/a-long-folder-name/with/many/parts/inside', name: 'inside', lastActivityAt: 1 }] }))
      await page.goto('/')
    })
    await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('button', { name: 'New project' }).click()
    await expect(page.getByRole('dialog', { name: 'New project' })).toBeVisible()
    await expect(page.getByRole('dialog').getByRole('list', { name: 'Folders Claude has worked in' })).toBeVisible()
    const results = await realPageAxe(page).analyze()
    expect(results.violations).toEqual([])
  })
}

// TR-005: NavItem and Tabs names start with their visible text; no rule is excluded, label-content-name-mismatch included.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`T03.11 axe on the NavItem and Tabs gallery sections in ${colorScheme} has no violations`, async ({ page }) => {
    test.slow()
    await readyForAxe(page, colorScheme, async () => {
      await page.route('**/api/**', (r) => r.abort())
      await page.goto('/__ds')
    })
    await expect(page.getByRole('link', { name: 'Playground 5 open tasks' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Due dates 2 due today or overdue' }).first()).toBeVisible()
    await expect(page.getByRole('link', { name: 'Board 5 open tasks' })).toBeVisible()
    for (const section of ['#ds-navitem', '#ds-tabs']) {
      const results = await realPageAxe(page).include(section).analyze()
      expect(results.violations, section).toEqual([])
    }
  })
}

// Pages with data need a server on fixture data (R-Q-3): the project board with tasks, and with an empty board, a missing folder and the warning.
test.describe('project board', () => {
  let run: Awaited<ReturnType<typeof startFixtureServer>>
  test.beforeAll(async () => {
    test.setTimeout(120_000)
    run = await startFixtureServer('default')
  })
  test.afterAll(async () => {
    await run.stop()
  })

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`T04.04 a11y /nope in ${colorScheme} has no axe violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await page.goto(`${run.url}/nope`)
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
      await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
      const results = await realPageAxe(page).analyze()
      expect(results.violations).toEqual([])
    })
  }

  // The Context tab: the editor on an existing file, the empty state with no file, and the folder-missing error.
  for (const [route, ready] of [
    ['/projects/p-dashboards/context', 'textbox'],
    ['/projects/p-playground/context', 'heading'],
    ['/projects/p-acme/context', 'alert'],
  ] as const) {
    for (const colorScheme of ['light', 'dark'] as const) {
      test(`T05.05 a11y ${route} in ${colorScheme} has no axe violations`, async ({ page }) => {
        await page.emulateMedia({ colorScheme })
        await page.goto(`${run.url}${route}`)
        await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
        const card = page.getByRole('region', { name: 'CLAUDE.md' })
        await expect(ready === 'textbox' ? card.getByRole('textbox') : ready === 'heading' ? card.getByRole('heading', { name: 'This folder has no CLAUDE.md yet' }) : card.getByRole('alert')).toBeVisible()
        const results = await realPageAxe(page).analyze()
        expect(results.violations).toEqual([])
      })
    }
  }

  // T13.06: a dirty editor leaves Archive and Delete project focusable and described.
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`T13.06 a11y /projects/p-dashboards/context with a dirty editor in ${colorScheme} has no axe violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await page.goto(`${run.url}/projects/p-dashboards/context`)
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
      await page.getByRole('textbox', { name: 'CLAUDE.md' }).fill('# Edited, not saved')
      await expect(page.getByRole('button', { name: 'Delete project' })).toHaveAttribute('aria-disabled', 'true')
      const results = await realPageAxe(page).analyze()
      expect(results.violations).toEqual([])
    })
  }

  // The Context tab's Change folder form open, with a refusal showing under it.
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`T05.06 a11y /projects/p-playground/context with the Change folder form open in ${colorScheme} has no axe violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await page.goto(`${run.url}/projects/p-playground/context`)
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
      await page.getByRole('button', { name: 'Change folder' }).click()
      await page.route('**/api/folders/check', (r) => r.fulfill({ json: { ok: false, reason: 'missing' } }))
      await page.getByRole('textbox', { name: /New folder/ }).fill('C:/nope')
      await page.getByRole('button', { name: 'Use this folder' }).click()
      await expect(page.getByRole('alert').filter({ hasText: "That folder isn't on this machine" })).toBeVisible()
      const results = await realPageAxe(page).analyze()
      expect(results.violations).toEqual([])
    })
  }

  for (const route of ['/projects/p-playground', '/projects/p-acme']) {
    for (const colorScheme of ['light', 'dark'] as const) {
      test(`T05.02 a11y ${route} in ${colorScheme} has no axe violations`, async ({ page }) => {
        await page.emulateMedia({ colorScheme })
        await page.goto(`${run.url}${route}`)
        await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
        await expect(page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: /^Board/ })).toBeVisible()
        // A missing folder has no CLAUDE.md tag (BUG-040); its banner shows instead.
        await expect(route === '/projects/p-acme' ? page.getByRole('alert').filter({ hasText: "folder isn't on this machine" }) : page.getByRole('link', { name: /CLAUDE\.md/ })).toBeVisible()
        const results = await realPageAxe(page).analyze()
        expect(results.violations).toEqual([])
      })
    }
  }

  // Due dates with the groups, the No due date disclosure open, and at 360 px (T06.07).
  for (const colorScheme of ['light', 'dark'] as const) {
    for (const width of [1280, 360]) {
      test(`T06.07 a11y /due at ${width} px in ${colorScheme} has no axe violations`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 })
        await page.emulateMedia({ colorScheme })
        await page.goto(`${run.url}/due`)
        await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
        await expect(page.getByRole('region', { name: /^Overdue/ }).getByRole('button', { name: /Renew the staging certificate/ })).toBeVisible()
        await page.getByRole('button', { name: /^No due date/ }).click()
        await expect(page.getByRole('button', { name: /^No date .*Give Kevin feedback/ })).toBeVisible()
        const results = await realPageAxe(page).analyze()
        expect(results.violations).toEqual([])
      })
    }
  }

  // The archived project's board and Context tab (T05.07), and the Archive dialog open on a live one.
  for (const route of ['/projects/p-oldsite', '/projects/p-oldsite/context']) {
    for (const colorScheme of ['light', 'dark'] as const) {
      test(`T05.07 a11y ${route} in ${colorScheme} has no axe violations`, async ({ page }) => {
        await page.emulateMedia({ colorScheme })
        await page.goto(`${run.url}${route}`)
        await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
        await expect(page.getByRole('button', { name: 'Unarchive project' })).toBeVisible()
        await expect(route.endsWith('context') ? page.getByRole('heading', { name: 'Folder' }) : page.getByRole('region', { name: /^Pending/ })).toBeVisible()
        await expect(page.getByText('Reading CLAUDE.md…')).toHaveCount(0)
        const results = await realPageAxe(page).analyze()
        expect(results.violations).toEqual([])
      })
    }
  }

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`T05.07 a11y the Archive dialog in ${colorScheme} has no axe violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await page.goto(`${run.url}/projects/p-playground`)
      await page.getByRole('button', { name: 'Archive project' }).click()
      await expect(page.getByRole('dialog', { name: 'Archive Playground?' })).toBeVisible()
      const results = await realPageAxe(page).analyze()
      expect(results.violations).toEqual([])
      await page.keyboard.press('Escape')
    })
  }

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`T05.08 a11y the Delete project dialog in ${colorScheme} has no axe violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await page.goto(`${run.url}/projects/p-playground/context`)
      await page.getByRole('button', { name: 'Delete project' }).click()
      await expect(page.getByRole('alertdialog', { name: 'Delete Playground?' })).toBeVisible()
      const results = await realPageAxe(page).analyze()
      expect(results.violations).toEqual([])
      await page.keyboard.press('Escape')
    })
  }

  // The grip's Move menu open on a card (T06.03).
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`T06.03 a11y /projects/p-playground with a Move menu open in ${colorScheme} has no axe violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await page.goto(`${run.url}/projects/p-playground`)
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
      await page.getByRole('button', { name: 'Move Fix login copy' }).click()
      await expect(page.getByRole('menu')).toBeVisible()
      await page.screenshot({ path: `test-results/shots/T06.03-move-menu-${colorScheme}.png` })
      const results = await realPageAxe(page).analyze()
      expect(results.violations).toEqual([])
    })
  }

  // The task drawer open over a board (T06.04, with History and Delete task from T06.05): a task with its fields, and an archived project's read-only one.
  for (const [route, name] of [
    ['/projects/p-playground?task=t-onboarding', 'Write onboarding checklist'],
    ['/projects/p-playground?task=t-login-copy', 'Fix login copy'],
    ['/projects/p-oldsite?task=t-old-pending', 'Redirect the old contact page'],
    ['/general?task=t-kevin', 'Give Kevin feedback about undocumented Jira tickets'],
    ['/general?task=t-steven', 'Help Steven understand the Agent SDK'],
  ] as const) {
    for (const colorScheme of ['light', 'dark'] as const) {
      test(`T06.04 a11y ${route} in ${colorScheme} has no axe violations`, async ({ page }) => {
        await page.emulateMedia({ colorScheme })
        await page.goto(`${run.url}${route}`)
        await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
        await expect(page.getByRole('dialog', { name })).toBeVisible()
        await expect(page.getByRole('heading', { name, level: 2 })).toBeFocused()
        const results = await realPageAxe(page).analyze()
        expect(results.violations).toEqual([])
      })
    }
  }

  // The Waiting banner (T07.06): a v1 desktop question (an app session now) with Respond, and a background one with the reply box; shots of drawer states #1 and #2.
  for (const [route, name, shot] of [
    ['/projects/p-playground?task=t-waiting', 'Pick a date library', 'waiting-desktop'],
    ['/projects/p-playground?task=t-needs-input', 'Choose a retry policy', 'waiting-background'],
  ] as const) {
    for (const colorScheme of ['light', 'dark'] as const) {
      test(`T07.06 a11y ${route} in ${colorScheme} has no axe violations`, async ({ page }) => {
        await page.emulateMedia({ colorScheme })
        await page.goto(`${run.url}${route}`)
        await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
        await expect(page.getByRole('dialog', { name })).toBeVisible()
        await expect(page.getByRole('region', { name: 'Claude is asking' })).toBeVisible()
        await page.screenshot({ path: `test-results/shots/T07.06-drawer-${shot}-${colorScheme}.png` })
        const results = await realPageAxe(page).analyze()
        expect(results.violations).toEqual([])
      })
    }
  }

  // The drawer's live banner, conversation and session details (T07.07): a background run working, and a v1 desktop conversation in review that loads as an app session (state #7).
  for (const [route, name, shot] of [
    ['/projects/p-playground?task=t-working', 'Wire calendar refresh', 'main'],
    ['/projects/p-playground?task=t-review-1', 'Tidy the README', 'in-review'],
  ] as const) {
    for (const colorScheme of ['light', 'dark'] as const) {
      test(`T07.07 a11y ${route} in ${colorScheme} has no axe violations`, async ({ page }) => {
        await page.emulateMedia({ colorScheme })
        await page.goto(`${run.url}${route}`)
        await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
        await expect(page.getByRole('dialog', { name })).toBeVisible()
        await expect(page.getByRole('heading', { name, level: 2 })).toBeFocused()
        if (shot === 'main') await expect(page.getByRole('log')).toContainText('Edited calendar.ts')
        await expect(page.getByRole('region', { name: 'Session' })).toBeVisible()
        await page.screenshot({ path: `test-results/shots/T07.07-drawer-${shot}-${colorScheme}.png` })
        const results = await realPageAxe(page).analyze()
        expect(results.violations).toEqual([])
      })
    }
  }

  // More options open over the drawer (T16.04): with the project's defaults, and with Plan and Don't open chosen.
  for (const colorScheme of ['light', 'dark'] as const) {
    for (const mode of ['default', 'chosen'] as const) {
      test(`T16.04 a11y More options (${mode}) in ${colorScheme} has no axe violations`, async ({ page }) => {
        await page.emulateMedia({ colorScheme })
        await page.goto(`${run.url}/projects/p-playground?task=t-login-copy`)
        await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
        await page.getByRole('button', { name: 'More options' }).click()
        const dialog = page.getByRole('dialog', { name: 'Start “Fix login copy” in Claude' })
        await expect(dialog.getByRole('textbox', { name: 'Prompt' })).toBeFocused()
        if (mode === 'chosen') {
          await dialog.getByRole('radio', { name: 'Plan' }).click()
          await dialog.getByRole('radio', { name: "Don't open" }).click()
        }
        await expect(dialog.getByText(mode === 'default' ? /^Claude edits files in this folder/ : /^Claude only reads and plans/)).toBeVisible()
        await page.screenshot({ path: `test-results/shots/T16.04-more-options-${mode}-${colorScheme}.png` })
        const results = await realPageAxe(page).analyze()
        expect(results.violations).toEqual([])
      })
    }
  }

  // The notes, and a past week that repeats clients of this week: each ClientNotes region has its own name (AC 6), with no axe rule disabled.
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`T10.01 a11y /notebooks/weekly-sync with notes in ${colorScheme} has no axe violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await page.goto(`${run.url}/notebooks/weekly-sync`)
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
      await page.getByRole('button', { name: /^Previous weeks/ }).click()
      await page.getByRole('button', { name: / · 2 notes$/ }).click()
      await expect(page.getByRole('region', { name: /^Initech, \w{3}, \w{3} \d+ – \w{3}, \w{3} \d+$/ })).toBeVisible()
      await expect(page.getByRole('region', { name: 'Initech', exact: true })).toBeVisible()
      const results = await realPageAxe(page).analyze()
      expect(results.violations).toEqual([])
    })
  }
})

// The drawer with its Project list open, over 12 projects (T06.04 AC 8): a Combobox and its listbox, inside the dialog.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`T06.04 a11y the drawer with the Project list open in ${colorScheme} has no axe violations`, async ({ page }) => {
    test.setTimeout(120_000)
    const big = await startFixtureServer('big')
    try {
      await page.emulateMedia({ colorScheme })
      await page.goto(`${big.url}/projects/p-big-01?task=t-big-001`)
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
      const project = page.getByRole('dialog').getByRole('combobox', { name: 'Project' })
      await project.focus()
      await page.keyboard.press('ArrowDown')
      await expect(page.getByRole('dialog').getByRole('listbox')).toBeVisible()
      const results = await realPageAxe(page).analyze()
      expect(results.violations).toEqual([])
    } finally {
      await big.stop().catch(() => {})
    }
  })
}

// T07.10: Home with the question toast showing, after a background run asks while Juan is there.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`T07.10 a11y / with the question toast in ${colorScheme} has no axe violations`, async ({ page }) => {
    test.setTimeout(90_000)
    const run = await startFixtureServer('default')
    try {
      await readyForAxe(page, colorScheme, () => page.goto(`${run.url}/`))
      const home = /Claude home \(CC_CLAUDE_HOME\)\s+(.+)/.exec(run.out())![1]!.trim()
      const file = findTranscript(home, 'fx-working')!
      const last = lastEntry(file)!
      const w = transcriptWriter({ sessionId: last.sessionId!, cwd: last.cwd as string, entrypoint: last.entrypoint as 'sdk-cli', parentUuid: last.uuid })
      appendLines(file, [w.text(REPLIES['needs-input'])])
      const toast = page.getByRole('alert').filter({ hasText: 'Claude needs answers in 3 tasks' })
      await expect(toast).toBeVisible({ timeout: 15_000 })
      await expect(toast.getByRole('button', { name: 'Respond' })).toBeVisible()
      const results = await realPageAxe(page).analyze()
      expect(results.violations).toEqual([])
    } finally {
      await run.stop().catch(() => {})
    }
  })
}

// T09.02: Home with the Waiting for you and Claude is working on panels filled, and again with the long question open.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`T09.02 a11y / with both panels filled in ${colorScheme} has no axe violations`, async ({ page }) => {
    test.setTimeout(90_000)
    const run = await startFixtureServer('default')
    try {
      await readyForAxe(page, colorScheme, () => page.goto(`${run.url}/`))
      await expect(page.getByRole('region', { name: 'Claude is working on' }).getByRole('link')).toHaveCount(1, { timeout: 30_000 })
      await expect(page.getByRole('region', { name: 'Waiting for you' }).getByRole('listitem')).toHaveCount(2)
      expect((await realPageAxe(page).analyze()).violations).toEqual([])
      await page.getByRole('button', { name: 'Show all' }).click()
      await expect(page.getByRole('button', { name: 'Show less' })).toBeVisible()
      expect((await realPageAxe(page).analyze()).violations).toEqual([])
    } finally {
      await run.stop().catch(() => {})
    }
  })
}

// T11.02: the command bar in each state over Home, in light and dark, wide and at 360 px (a bottom sheet). The stub claude answers the parser with the `#reply:` in the sentence.
test.describe('command bar', () => {
  let run: Awaited<ReturnType<typeof startFixtureServer>>
  test.beforeAll(async () => {
    test.setTimeout(120_000)
    run = await startFixtureServer('default')
  })
  test.afterAll(async () => {
    await run.stop()
  })

  const states: Array<[string, string | undefined, string]> = [
    ['examples', undefined, 'Try'],
    ['understood', `add a task #reply:${JSON.stringify({ action: 'add_task', title: 'Hook up calendar', projectId: 'p-dashboards', due: '2026-11-13' })}`, 'Claude understood'],
    ['which task', `move it #reply:${JSON.stringify({ action: 'move', taskIds: ['t-review-1', 't-review-2'], status: 'done' })}`, 'Which task?'],
    ['not understood', `weather #reply:${JSON.stringify({ understood: false })}`, "Couldn't tell what to do."],
    ['archived', `old site #reply:${JSON.stringify({ action: 'add_task', title: 'A', projectId: 'p-oldsite' })}`, 'Old Site is archived.'],
  ]

  for (const width of [1280, 360]) {
    for (const colorScheme of ['light', 'dark'] as const) {
      for (const [state, sentence, shown] of states) {
        test(`T11.02 a11y the command bar (${state}) at ${width} px in ${colorScheme} has no axe violations`, async ({ page }) => {
          await page.setViewportSize({ width, height: width === 360 ? 800 : 900 })
          await readyForAxe(page, colorScheme, async () => {
            await page.goto(`${run.url}/`)
          })
          await page.keyboard.press('Control+k')
          const bar = page.getByRole('dialog', { name: 'Command bar' })
          await expect(bar).toBeVisible()
          if (sentence) {
            await page.getByLabel('Tell Claude what to do').fill(sentence)
            await page.keyboard.press('Enter')
          }
          await expect(bar).toContainText(shown)
          const results = await realPageAxe(page).analyze()
          expect(results.violations).toEqual([])
        })
      }
    }
  }
})

// The hooks notice on Home, and Settings with the hooks row and the Remove hooks dialog, on a live server (T12.05).
for (const colorScheme of ['light', 'dark'] as const) {
  test(`T12.05 a11y the hooks notice, the hooks row and the Remove hooks dialog in ${colorScheme} have no axe violations`, async ({ page }) => {
    test.setTimeout(90_000)
    const run = await startFixtureServer('default')
    try {
      await readyForAxe(page, colorScheme, () => page.goto(`${run.url}/`))
      await expect(page.getByRole('status').filter({ hasText: 'Command Center added its hooks to Claude Code.' })).toBeVisible()
      expect((await realPageAxe(page).analyze()).violations).toEqual([])
      await page.goto(`${run.url}/settings#claude`)
      await expect(page.getByTestId('hooks-state')).toContainText('Installed in')
      expect((await realPageAxe(page).analyze()).violations).toEqual([])
      await page.getByRole('button', { name: 'Remove hooks' }).click()
      await expect(page.getByRole('dialog', { name: "Remove Command Center's hooks?" })).toBeVisible()
      // The dialog fades in even with reduced motion; axe reads its colours once that is done.
      await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))
      expect((await realPageAxe(page).analyze()).violations).toEqual([])
    } finally {
      await run.stop().catch(() => {})
    }
  })
}

// Settings → Claude model with the cost line showing (T12.06), on a live server whose data folder holds the fixture log.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`T12.06 a11y /settings with the cost line in ${colorScheme} has no axe violations`, async ({ page }) => {
    test.setTimeout(90_000)
    const run = await startFixtureServer('default')
    try {
      const logs = path.join(/Data folder \(CC_DATA\)\s+(.+)/.exec(run.out())![1].trim().split('  (')[0], 'logs')
      mkdirSync(logs, { recursive: true })
      copyFileSync(path.resolve(import.meta.dirname, '../fixtures/claude-calls.jsonl'), path.join(logs, 'claude-calls.jsonl'))
      await readyForAxe(page, colorScheme, () => page.goto(`${run.url}/settings`))
      await expect(page.getByText(/^Last 7 days:/)).toBeVisible()
      expect((await realPageAxe(page).analyze()).violations).toEqual([])
    } finally {
      await run.stop().catch(() => {})
    }
  })
}

// T13.02: the sweep. Every real route and overlay state on one fixture server, at 360 px, by keyboard and with reduced motion.
test.describe('T13.02 sweep', () => {
  let run: Awaited<ReturnType<typeof startFixtureServer>>
  test.beforeAll(async () => {
    test.setTimeout(120_000)
    run = await startFixtureServer('default')
  })
  test.afterAll(async () => {
    await run.stop()
  })

  const routes = ['/', '/projects/p-playground', '/projects/p-playground/context', '/projects/p-oldsite', '/projects/p-oldsite/context', '/general', '/due', '/notebooks/weekly-sync', '/settings', '/nope', '/projects/p-playground?task=t-login-copy']

  // AC 1 and AC 3: no page scrolls sideways at 360 px (only a board's lanes do, and they are not the document), and axe holds there too.
  for (const colorScheme of ['light', 'dark'] as const) {
    for (const route of routes) {
      test(`T13.02 ${route} at 360 px in ${colorScheme} has no sideways scroll and no axe violations`, async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 800 })
        await readyForAxe(page, colorScheme, () => page.goto(`${run.url}${route}`))
        await page.getByRole('main').or(page.getByRole('dialog')).first().waitFor()
        const sizes = await page.evaluate(() => ({ page: [document.documentElement.scrollWidth, document.documentElement.clientWidth], body: [document.body.scrollWidth, document.body.clientWidth] }))
        expect(sizes.page[0]).toBeLessThanOrEqual(sizes.page[1]!)
        expect(sizes.body[0]).toBeLessThanOrEqual(sizes.body[1]!)
        expect((await realPageAxe(page).analyze()).violations).toEqual([])
      })
    }
  }

  // The sidebar overlay at 360 px, in both themes.
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`T13.02 the sidebar overlay at 360 px in ${colorScheme} has no sideways scroll and no axe violations`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 800 })
      await readyForAxe(page, colorScheme, () => page.goto(`${run.url}/`))
      await page.getByRole('button', { name: 'Menu' }).click()
      await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Playground/ })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
      expect((await realPageAxe(page).analyze()).violations).toEqual([])
    })
  }

  // The Discard dialog from a dirty CLAUDE.md editor (T05.05); no other overlay state was missing from the per-ticket axe tests.
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`T13.02 a11y the Discard changes dialog in ${colorScheme} has no axe violations`, async ({ page }) => {
      await readyForAxe(page, colorScheme, () => page.goto(`${run.url}/projects/p-dashboards/context`))
      await page.getByRole('textbox', { name: 'CLAUDE.md' }).fill('# Edited, not saved')
      await page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: /^Board/ }).click()
      await expect(page.getByRole('alertdialog', { name: 'Discard changes to CLAUDE.md?' })).toBeVisible()
      await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))
      expect((await realPageAxe(page).analyze()).violations).toEqual([])
    })
  }

  // AC 4: under reduced motion no LiveDot pulses, no skeleton shimmers and the drawer does not slide; without it they do (so the check can fail).
  const animationOf = (page: Page, selector: string) =>
    page.locator(selector).first().evaluate((el) => ({ name: getComputedStyle(el).animationName, running: el.getAnimations().length }))

  for (const reduced of [true, false]) {
    test(`T13.02 ${reduced ? 'reduced motion: no LiveDot, skeleton or drawer animates' : 'control: LiveDot, skeleton and drawer animate without it'}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
      await page.route('**/api/**', (r) => r.abort())
      await page.goto('/__ds')
      await page.getByTestId('ds-livedot-pulse').scrollIntoViewIfNeeded()
      const pulse = await animationOf(page, '[data-testid="ds-livedot-pulse"] .cc-live')
      expect(pulse.name === 'none').toBe(reduced)
      expect(pulse.running === 0).toBe(reduced)

      // A skeleton on Home while /api/state is on its way (held until the check is done), then a drawer on a board.
      let release = () => {}
      const held = new Promise<void>((resolve) => (release = resolve))
      await page.unroute('**/api/**')
      await page.route('**/api/state', async (route) => {
        await held
        await route.continue()
      })
      await page.goto(`${run.url}/`)
      const skeleton = await animationOf(page, '.cc-skel__bar')
      expect(skeleton.name === 'none').toBe(reduced)
      expect(skeleton.running === 0).toBe(reduced)
      release()
      await expect(page.locator('.cc-stat__value')).toHaveCount(5)
      await page.unroute('**/api/state')

      await page.goto(`${run.url}/projects/p-playground?task=t-login-copy`)
      await expect(page.getByRole('dialog', { name: 'Fix login copy' })).toBeVisible()
      expect((await animationOf(page, '.cc-drawer')).name === 'none').toBe(reduced)
    })
  }

  // AC 2: Tab follows each handoff screen's keyboard path. `path` lists the stops in order; other stops may sit between them (a banner, a disclosure).
  const stopOf = (page: Page) =>
    page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el || el === document.body) return 'BODY'
      const label = el.getAttribute('aria-label') || el.innerText?.trim().replace(/\s+/g, ' ') || el.getAttribute('title') || ''
      return `${el.getAttribute('role') ?? el.tagName.toLowerCase()}:${label}`
    })

  /** Tabs until every pattern of `path` has matched in order, or fails with the stops seen. */
  const tabThrough = async (page: Page, path: RegExp[]) => {
    const seen: string[] = []
    let next = 0
    for (let step = 0; step < 90 && next < path.length; step++) {
      await page.keyboard.press('Tab')
      const stop = await stopOf(page)
      seen.push(stop)
      if (path[next]!.test(stop)) next++
    }
    expect(next, `Tab reached ${next} of ${path.length} stops, the next being ${path[next]}. Stops seen:\n${seen.join('\n')}`).toBe(path.length)
  }

  /**
   * Tabs once per pattern of `path`, from the page start, and requires each stop to match its pattern: an extra, missing or reordered stop
   * fails. One more Tab must then leave the list (the browser's own controls take focus, so the page shows none).
   */
  const tabExactly = async (page: Page, path: RegExp[]) => {
    const seen: string[] = []
    for (const pattern of path) {
      await page.keyboard.press('Tab')
      seen.push(await stopOf(page))
      expect(seen.at(-1), `Stop ${seen.length} should match ${pattern}. Stops seen: ${seen.join(' | ')}`).toMatch(pattern)
    }
    await page.keyboard.press('Tab')
    expect(await stopOf(page), `Tab after the last stop should leave the page. Stops seen: ${seen.join(' | ')}`).toBe('BODY')
  }

  const keyboardPaths: Array<{ screen: string; route: string; prepare?: (page: Page) => Promise<void>; path: RegExp[] }> = [
    { screen: 'Project board', route: '/projects/p-playground', path: [/^a:Home/, /^button:Add task/, /^button:Archive project/, /^a:Create CLAUDE\.md/, /^a:Board /, /^a:Context/, /^button:Write onboarding checklist/, /^button:Move Write onboarding checklist/, /^button:Start in Claude: Write onboarding checklist/, /^button:Fix login copy/, /^button:Add task to Playground/, /^button:Show older/] },
    { screen: 'Project context with a file', route: '/projects/p-dashboards/context', prepare: (page) => page.getByRole('textbox', { name: 'CLAUDE.md' }).fill('# Edited'), path: [/^a:Home/, /^a:Board /, /^a:Context/, /^textarea:/, /^button:Save/, /^button:Discard/, /^button:Open folder/, /^button:Copy path/, /^button:Change folder/, /^input:/, /^radio:/, /^radio:/, /^button:Archive project/, /^button:Delete project/] },
    { screen: 'Archived project', route: '/projects/p-oldsite', path: [/^a:Old Site/, /^button:Unarchive project/, /^a:Board /, /^a:Context/, /^button:Redirect the old contact page/] },
    { screen: 'General tasks', route: '/general', path: [/^button:Add task/, /^button:Give Kevin feedback/, /^button:Move Give Kevin feedback/, /^button:Add task to General tasks/, /^button:Help Steven/, /^button:Open conversation: Help Steven/] },
    { screen: 'Due dates', route: '/due', path: [/^select:/, /^button:Add task/, /^button:\d{1,2} [A-Z][a-z]{2}/, /^button:\d{1,2} [A-Z][a-z]{2}/, /^button:No due date/] },
    { screen: 'Weekly sync notes', route: '/notebooks/weekly-sync', path: [/^button:Copy this week/, /^button:Notebook settings and clients/, /^button:Edit note: /, /^button:Previous weeks/, /^textarea:/] },
    { screen: 'Settings', route: '/settings', path: [/^button:Check again/, /^button:Remove hooks/, /^select:Opus/, /^radio:System/] },
  ]

  for (const { screen, route, prepare, path } of keyboardPaths) {
    test(`T13.02 keyboard path: ${screen} follows its handoff screen`, async ({ page }) => {
      await page.goto(`${run.url}${route}`)
      await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Playground/ }).waitFor()
      await page.waitForLoadState('networkidle')
      await prepare?.(page)
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await tabThrough(page, path)
    })
  }

  // CR13.02-03 (F-108): Home's Tab order is the handoff's, stop for stop. A fresh server, so the hooks notice is showing; the default store has two
  // Waiting items, one with a long question (Show all) and one without, and no more than the list shows (no Show N more).
  test('T13.09 keyboard path: Home is exactly the handoff order', async ({ page }) => {
    test.setTimeout(120_000)
    const home = await startFixtureServer('default')
    try {
      await page.goto(`${home.url}/`)
      await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Playground/ }).waitFor()
      await expect(page.getByRole('link', { name: 'Open Settings' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Show all' })).toHaveCount(1)
      await expect(page.getByRole('button', { name: /^Respond to / })).toHaveCount(2)
      await page.waitForLoadState('networkidle')
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await tabExactly(page, [
        /^a:Skip to content$/,
        // The sidebar: Home, Due dates, General tasks, General conversations (T16.12), the notebook, the projects, New project, Archived projects, Settings, then the status links (the helper's while sessions run: the default store has waiting ones).
        /^a:Home$/,
        /^a:Due dates /,
        /^a:General tasks /,
        /^a:General conversations$/,
        /^a:Weekly sync notes /,
        /^a:Acme Portal /,
        /^a:Dashboards /,
        /^a:Playground /,
        /^button:New project$/,
        /^button:Archived projects /,
        /^a:Settings$/,
        /^a:Claude CLI /,
        /^a:Google Calendar /,
        /^a:Background helper: \d+ working$/,
        // The hooks notice, above the header: Open Settings, then Close.
        /^a:Open Settings$/,
        /^button:Close$/,
        /^button:Add task$/,
        /^button:Tell Claude what to do/,
        // Per Waiting item: the title, Show all when the question is long, then Respond.
        /^button:Pick a date library$/,
        /^button:Show all$/,
        /^button:Respond to Pick a date library$/,
        /^button:Choose a retry policy$/,
        /^button:Respond to Choose a retry policy$/,
        /^button:Refresh calendar$/,
        /^a:Join Design review$/,
        /^a:Join Client check-in$/,
        /^a:Wire calendar refresh, /,
        /^a:Acme Portal /,
        /^a:Dashboards /,
        /^a:Playground /,
      ])
    } finally {
      await home.stop()
    }
  })

  test('T13.02 keyboard path: the task drawer follows its handoff screen and Escape returns focus to the card', async ({ page }) => {
    await page.goto(`${run.url}/projects/p-playground`)
    const card = page.getByRole('button', { name: /^Fix login copy, Pending/ })
    await card.click()
    const drawer = page.getByRole('dialog', { name: 'Fix login copy' })
    await expect(page.getByRole('heading', { name: 'Fix login copy', level: 2 })).toBeFocused()
    await tabThrough(page, [/^button:Edit title/, /^button:Close/, /^textarea:/, /^select:/, /^button:Start in Claude/, /^button:More options/, /^button:Delete task/])
    await page.keyboard.press('Escape')
    await expect(drawer).toBeHidden()
    await expect(card).toBeFocused()
  })
})

// AC 6: one shared builder for every real page, no rule excluded, and the /__ds blocks the only place landmark-unique is disabled.
test.describe('T13.02 the axe run on real pages switches no rule off', () => {
  const testsDir = path.resolve(import.meta.dirname, '..')
  const sources = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(path.join(dir, e.name)) : e.name.endsWith('.ts') || e.name.endsWith('.mjs') ? [path.join(dir, e.name)] : []))
  const linesOf = (file: string) => readFileSync(file, 'utf8').split('\n').map((text, i) => ({ text, at: `${path.relative(testsDir, file).replaceAll('\\', '/')}:${i + 1}` }))
  const switches = /\.disableRules\(|\.exclude\(|\.withRules\(|\.withTags\(|enabled:\s*false/

  test('T13.02 no spec outside the /__ds blocks disables, excludes or selects axe rules (AC 6)', () => {
    const found = sources(testsDir).flatMap(linesOf).filter((l) => switches.test(l.text))
    const outside = found.filter((l) => !/^e2e\/ds-[\w-]+\.spec\.ts:/.test(l.at) && !l.text.includes("'/__ds'"))
    expect(outside, 'Only ds-*.spec.ts and the /__ds line of a11y.spec.ts may switch a rule off').toEqual([])
    expect(found.filter((l) => /disableRules/.test(l.text) && !/landmark-unique/.test(l.text))).toEqual([])
    expect(readFileSync(path.join(import.meta.dirname, 'axe.ts'), 'utf8')).not.toMatch(/disableRules|exclude|withRules|withTags|enabled:\s*false/)
  })

  test('T13.02 the shared builder runs every non-deprecated, non-experimental wcag2a, wcag2aa and wcag22aa rule (AC 6)', async ({ page }) => {
    await page.route('**/api/**', (r) => r.abort())
    await page.goto('/settings')
    const results = await realPageAxe(page).analyze()
    const ran = new Set([...results.passes, ...results.violations, ...results.incomplete, ...results.inapplicable].map((r) => r.id))
    const expected = axe.getRules(['wcag2a', 'wcag2aa', 'wcag22aa']).filter((r) => !r.tags.includes('deprecated') && !r.tags.includes('experimental'))
    expect(expected.length).toBeGreaterThan(50)
    expect(expected.filter((r) => !ran.has(r.ruleId)).map((r) => r.ruleId)).toEqual([])
    expect(ran.has('target-size')).toBe(true)
  })
})

// T13.02 exploration: a route change that is not a sidebar link or a tab (Back, Forward, a toast's View) must not leave focus on the body.
test('T13.02 focus lands on main, never the body, after a toast View, Back and Forward', async ({ page }) => {
  test.setTimeout(90_000)
  const run = await startFixtureServer('default')
  try {
    await page.goto(`${run.url}/`)
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Playground/ }).waitFor()
    await page.keyboard.press('Control+k')
    const task = JSON.stringify({ action: 'add_task', title: 'Sweep task', projectId: 'p-playground' })
    await page.getByLabel('Tell Claude what to do').fill(`add a task #reply:${task}`)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Command bar' })).toContainText('Claude understood')
    await page.keyboard.press('Enter')
    const view = page.getByRole('button', { name: 'View' })
    await expect(view).toBeVisible()
    for (let step = 0; step < 60 && !(await view.evaluate((el) => el === document.activeElement)); step++) await page.keyboard.press('Tab')
    await expect(view).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/projects\/p-playground$/)
    await expect(page.locator('main#cc-main')).toBeFocused()
    await page.goBack()
    await expect(page).toHaveURL(`${run.url}/`)
    await expect(page.locator('main#cc-main')).toBeFocused()
    await page.goForward()
    await expect(page).toHaveURL(/\/projects\/p-playground$/)
    await expect(page.locator('main#cc-main')).toBeFocused()
  } finally {
    await run.stop().catch(() => {})
  }
})
