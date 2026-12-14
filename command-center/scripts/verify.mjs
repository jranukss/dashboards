/**
 * `npm run verify` (T19.08): runs typecheck, lint, test, e2e and e2e:app in order, each to the end even when an earlier
 * one failed, then prints one summary table and exits non-zero if any step failed.
 */
import { spawn } from 'node:child_process'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const STEPS = ['typecheck', 'lint', 'test', 'e2e', 'e2e:app']

// The escape character is the point: this strips terminal colour codes.
// oxlint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;]*m/g
const FAILING_FILE = /(?:\bFAIL\s+(?:\|[\w-]+\|\s+)?|›\s*)([\w./\\-]+\.(?:test|spec)\.tsx?)/g

/** The test files named by failures in a step's output (vitest `FAIL` lines, Playwright `file › title` lines). */
export function failingFiles(output) {
  const found = new Set()
  for (const match of output.replace(ANSI, '').matchAll(FAILING_FILE)) found.add(match[1].replaceAll('\\', '/'))
  return [...found]
}

/** One summary table: step, pass/fail, duration, failing files. */
export function summary(results) {
  const rows = [['step', 'result', 'time', 'failing files'], ...results.map((r) => [r.step, r.ok ? 'pass' : 'FAIL', `${(r.ms / 1000).toFixed(1)}s`, r.files.join(', ')])]
  const widths = rows[0].map((_, column) => Math.max(...rows.map((row) => row[column].length)))
  const lines = rows.map((row) => row.map((cell, column) => cell.padEnd(widths[column])).join('  ').trimEnd())
  return [lines[0], widths.map((w) => '-'.repeat(w)).join('  '), ...lines.slice(1)].join('\n')
}

/**
 * Runs every step in order. `run(step)` resolves `{ ok, output }`; a step that throws counts as failed.
 * Returns the results and whether all passed.
 */
export async function runSteps(steps, run, now = Date.now) {
  const results = []
  for (const step of steps) {
    const started = now()
    let outcome
    try {
      outcome = await run(step)
    } catch (error) {
      outcome = { ok: false, output: String(error) }
    }
    results.push({ step, ok: outcome.ok === true, ms: now() - started, files: outcome.ok === true ? [] : failingFiles(outcome.output ?? '') })
  }
  return { results, ok: results.every((r) => r.ok) }
}

let current
function runNpmScript(root, step) {
  return new Promise((resolve) => {
    const npm = process.env.npm_execpath
    const child = npm ? spawn(process.execPath, [npm, 'run', step], { cwd: root, stdio: ['inherit', 'pipe', 'pipe'] }) : spawn('npm', ['run', step], { cwd: root, stdio: ['inherit', 'pipe', 'pipe'], shell: process.platform === 'win32' })
    current = child
    let output = ''
    for (const [stream, sink] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) {
      stream.on('data', (chunk) => {
        output += chunk
        sink.write(chunk)
      })
    }
    child.on('error', (error) => resolve({ ok: false, output: String(error) }))
    child.on('close', (code) => resolve({ ok: code === 0, output }))
  })
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = path.resolve(import.meta.dirname, '..')
  // Ctrl+C reaches the running step through the shared console; verify stops with it instead of starting the next one.
  process.on('SIGINT', () => {
    current?.kill()
    process.exit(130)
  })
  const { results, ok } = await runSteps(STEPS, (step) => {
    console.log(`\n> verify: ${step}`)
    return runNpmScript(root, step)
  })
  console.log(`\n${summary(results)}\n`)
  process.exit(ok ? 0 : 1)
}
