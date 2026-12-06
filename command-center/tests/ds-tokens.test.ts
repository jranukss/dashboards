import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from 'vitest'

const root = path.join(import.meta.dirname, '..')
const port = readFileSync(path.join(root, 'src/ds/styles/tokens.css'), 'utf8')
const source = readFileSync(path.join(root, '../design/system/project/tokens.css'), 'utf8')

/** The text of one theme block: `light` is the :root block, `dark` the [data-theme="dark"] block. */
function block(css: string, theme: 'light' | 'dark') {
  const start = css.indexOf(theme === 'light' ? ':root' : '[data-theme="dark"]')
  return css.slice(start, css.indexOf('}', start))
}
const decls = (css: string, name: RegExp) =>
  Array.from(css.matchAll(/--([\w-]+):\s*([^;]+);/g))
    .filter((m) => name.test(m[1]!))
    .map((m) => `${m[1]}:${m[2]!.trim()}`)

for (const theme of ['light', 'dark'] as const) {
  test(`T16.01 the ${theme} theme has the 21 term-* colours with the design system's values`, () => {
    const mine = decls(block(port, theme), /^term-/)
    expect(mine).toHaveLength(21)
    expect(mine).toEqual(decls(block(source, theme), /^term-/))
  })
}

test('T16.01 chat-width is 800px as in the design system', () => {
  expect(decls(port, /^chat-width$/)).toEqual(['chat-width:800px'])
  expect(decls(source, /^chat-width$/)).toEqual(['chat-width:800px'])
})

test('T16.22 session-log-min and dock-min are as in the design system', () => {
  for (const css of [port, source]) {
    expect(decls(css, /^(session-log-min|dock-min)$/)).toEqual(['session-log-min:6rem', 'dock-min:15rem'])
  }
})
