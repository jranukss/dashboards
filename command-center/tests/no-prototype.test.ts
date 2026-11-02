import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from 'vitest'

const root = path.join(import.meta.dirname, '..')

/** Every source file of the app, the server and the shared model. */
const sources = ['src', 'server', 'shared']
  .flatMap((dir) => (readdirSync(path.join(root, dir), { recursive: true, encoding: 'utf8' }) as string[]).map((f) => `${dir}/${f.split(path.sep).join('/')}`))
  .filter((f) => /\.(ts|tsx)$/.test(f))

test('T04.01 the prototype UI and its sample data are gone (negative; R-DATA-8)', () => {
  for (const dir of ['src/state', 'src/views', 'src/components']) expect(existsSync(path.join(root, dir)), dir).toBe(false)
  // `src/features/<name>/` is where v1's features live; only the prototype's own top-level files are gone.
  for (const name of ['AddTaskDialog', 'CloseProject', 'CommandBar', 'NewProjectDialog', 'RunClaudeDialog', 'TaskChat', 'TaskCode', 'TaskDrawer']) expect(existsSync(path.join(root, 'src/features', `${name}.tsx`)), name).toBe(false)
  for (const name of ['chatSim', 'notebookAgent', 'parseCommand', 'seed', 'folders', 'util']) expect(existsSync(path.join(root, 'src/lib', `${name}.ts`)), name).toBe(false)
  for (const file of ['src/App.tsx', 'src/main.tsx']) expect(existsSync(path.join(root, file)), file).toBe(false)
})

test('T04.01 no source file imports a deleted prototype module', () => {
  const gone = /from\s+['"][^'"]*\/(state\/(store|types|seed)|views\/|components\/(ui|Sidebar|Notifications|git)|lib\/(chatSim|notebookAgent|parseCommand|seed|folders|util))[^'"]*['"]/
  expect(sources.length).toBeGreaterThan(50)
  expect(sources.filter((f) => gone.test(readFileSync(path.join(root, f), 'utf8')))).toEqual([])
})

// BUG-007 was the prototype keeping the whole store in the browser under `command-center:v3` and writing it to /api/data. The task drawer's
// per-task details drafts (`cc:draft:<id>`, T06.04) are the one allowed use of localStorage.
test('T04.01 nothing in the browser code uses the prototype store key or writes to /api/data (BUG-007)', () => {
  const offenders = sources.filter((f) => f.startsWith('src/') && /command-center:v3|\/api\/data/.test(readFileSync(path.join(root, f), 'utf8')) && !f.endsWith('.test.tsx'))
  expect(offenders).toEqual([])
})
