// T22.01 finding 3 (second view): each agentSession.* method and the Orca renderer folders that call it.
//   node spike/T22.01/method-callers.mjs <orca clone>
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const root = process.argv[2]
const SKIP = /\.(test|spec|fixture|stories)\.[tj]sx?$/
const methods = new Map()
const walkDir = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walkDir(path)
    else if (/\.tsx?$/.test(name) && !SKIP.test(name)) {
      const rel = relative(join(root, 'src/renderer/src'), path).split(sep).join('/')
      const folder = rel.split('/').slice(0, rel.startsWith('components/native-chat') ? 4 : 3).join('/')
      for (const match of readFileSync(path, 'utf8').matchAll(/'agentSession\.([A-Za-z.]+)'/g)) {
        const set = methods.get(match[1]) ?? new Set()
        set.add(folder)
        methods.set(match[1], set)
      }
    }
  }
}
walkDir(join(root, 'src/renderer/src'))
for (const [method, folders] of [...methods].sort()) console.log(`${method}: ${[...folders].sort().join(', ')}`)
