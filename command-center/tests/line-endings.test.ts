import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { expect, it } from 'vitest'

it('T19.08 no tracked file under command-center/ is CRLF in the index (AC 4)', () => {
  const root = path.resolve(import.meta.dirname, '..')
  const listing = execFileSync('git', ['ls-files', '--eol', '.'], { cwd: root, encoding: 'utf8' })
  const crlf = listing.split('\n').filter((line) => line.startsWith('i/crlf'))
  expect(crlf).toEqual([])
})
