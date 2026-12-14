// T22.01 finding 3: for each chat-parity item (CP-nn in product/chat-parity/inventory.md), the agentSession.* methods and
// window.api.* calls found in the Orca files and folders the inventory names for it.
//   node spike/T22.01/cp-methods.mjs <orca clone> <inventory.md>
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const [root, inventory] = process.argv.slice(2)
const chat = join(root, 'src/renderer/src/components/native-chat')
const SKIP = /\.(test|spec|fixture|stories)\.[tj]sx?$/
const all = []
const walkDir = (dir, out) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walkDir(path, out)
    else if (/\.tsx?$/.test(name) && !SKIP.test(name)) out.push(path)
  }
  return out
}
walkDir(chat, all)
const byBase = new Map()
for (const file of all) {
  const base = file.split(/[\\/]/).pop()
  byBase.set(base, [...(byBase.get(base) ?? []), file])
}

function filesFor(token) {
  const clean = token.replace(/`/g, '').replace(/\*+$/, '')
  const candidates = clean.startsWith('src/') ? [join(root, clean)] : [join(chat, clean)]
  for (const candidate of candidates) {
    if (existsSync(candidate)) return statSync(candidate).isDirectory() ? walkDir(candidate, []) : [candidate]
  }
  return byBase.get(clean.split('/').pop()) ?? []
}

const rows = readFileSync(inventory, 'utf8').split('\n').filter((line) => /^\| CP-\d+ /.test(line))
for (const row of rows) {
  const cells = row.split('|').map((cell) => cell.trim())
  const id = cells[1]
  const paths = [...cells[3].matchAll(/`([^`]+)`/g)].map((match) => match[1]).filter((path) => /[./]/.test(path) && !/ /.test(path))
  const methods = new Set()
  const api = new Set()
  let scanned = 0
  for (const path of paths) {
    for (const file of filesFor(path)) {
      scanned += 1
      const text = readFileSync(file, 'utf8')
      for (const match of text.matchAll(/'(agentSession\.[A-Za-z.]+)'/g)) methods.add(match[1])
      for (const match of text.matchAll(/window\.api\.([a-zA-Z]+)\.([a-zA-Z]+)/g)) api.add(`${match[1]}.${match[2]}`)
    }
  }
  console.log(`${id} | ${cells[2].slice(0, 60)} | files ${scanned} | ${[...methods].sort().map((m) => m.replace('agentSession.', '')).join(', ') || '-'} | ${[...api].sort().join(', ') || '-'}`)
}
