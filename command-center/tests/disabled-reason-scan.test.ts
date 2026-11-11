import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from 'vitest'

const root = path.join(import.meta.dirname, '..')
const files = (readdirSync(path.join(root, 'src'), { recursive: true, encoding: 'utf8' }) as string[])
  .map((f) => `src/${f.split(path.sep).join('/')}`)
  .filter((f) => /\.tsx$/.test(f) && !/\.test\.tsx$/.test(f))

/** The attribute text of every `<Button`, `<IconButton` or `<button` opening tag in `source` (braces and strings are skipped, so `=>` does not end a tag). */
function openingTags(source: string): string[] {
  const tags: string[] = []
  for (const start of source.matchAll(/<(Button|IconButton|button)\b/g)) {
    let depth = 0
    let quote = ''
    let i = start.index + start[0].length
    for (; i < source.length; i++) {
      const c = source[i]
      if (quote) {
        if (c === quote) quote = ''
      } else if (c === '"' || c === "'" || (c === '`' && depth > 0)) quote = c
      else if (c === '{') depth++
      else if (c === '}') depth--
      else if (c === '>' && depth === 0) break
    }
    tags.push(source.slice(start.index, i))
  }
  return tags
}

// BUG-059, T13.07: a button that is unavailable for a reason keeps focus and says why through `disabledReason`, never a native `disabled` with a title.
test('T13.07 no Button, IconButton or inner button sets native disabled together with a reason title (negative)', () => {
  const hasNativeDisabled = /\sdisabled(?=[\s=/>]|$)/
  const hasReasonTitle = /\stitle=\{[^}]*(CANNOT_SAVE_REASON|UNSAVED_REASON|reason|Reason)|Save or discard your changes/
  const offenders = files.flatMap((f) => openingTags(readFileSync(path.join(root, f), 'utf8')).filter((t) => hasNativeDisabled.test(t) && hasReasonTitle.test(t)).map((t) => `${f}: ${t.replace(/\s+/g, ' ').slice(0, 120)}`))
  expect(offenders).toEqual([])
})

test('T13.07 the scan reads real tags (it finds the buttons that use disabledReason)', () => {
  const tags = files.flatMap((f) => openingTags(readFileSync(path.join(root, f), 'utf8')))
  expect(tags.length).toBeGreaterThan(100)
  expect(tags.filter((t) => /disabledReason|\{\.\.\.gate\}/.test(t)).length).toBeGreaterThan(20)
  expect(openingTags('<Button disabled title={CANNOT_SAVE_REASON} onClick={() => x}>')).toHaveLength(1)
  expect(openingTags('<Button disabled title={CANNOT_SAVE_REASON} onClick={() => x}>')[0]).toContain('onClick')
})
