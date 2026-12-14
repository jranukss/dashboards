// T22.01 finding 1: sorts the edges that leave the chat into stub, copy-as-is and ours, from the boundary JSON that
// `node scripts/orca-walk.mjs <clone> <entries> --own=<prefixes> --json` printed.
//   node spike/T22.01/classify.mjs <boundary.json> <orca clone>
import { readFileSync, writeFileSync } from 'node:fs'
import { walk } from '../../scripts/orca-walk.mjs'
import { isAdapted, isLeftOut, LEFT_OUT_PREFIXES } from './left-out.mjs'

const [file, root] = process.argv.slice(2)
const { boundary, filesReached, owned } = JSON.parse(readFileSync(file, 'utf8'))

const stub = []
const keep = []
const adapt = []
for (const entry of boundary) {
  if (isAdapted(entry.to)) {
    adapt.push(entry)
    continue
  }
  const left = isLeftOut(entry.to)
  // A small module that reaches almost nothing is copied as it is; a left-out area or anything that reaches the app is stubbed.
  if (left || entry.reach > 150) stub.push(entry)
  else keep.push(entry)
}
const reached = (entries) => {
  const seen = new Set()
  for (const entry of entries) for (const name of walk(root, [entry.to], { stop: LEFT_OUT_PREFIXES }).list) if (!isLeftOut(name)) seen.add(name)
  return seen
}
const copyReach = reached(keep)
const out = { filesReached, owned, stubTargets: stub.length, copyTargets: keep.length, adaptTargets: adapt.length, copyFilesBroughtIn: copyReach.size, stub, keep, adapt }
writeFileSync(file.replace(/\.json$/, '-classified.json'), JSON.stringify(out, null, 1))
console.log(`${filesReached} files reached in the chat's own folders; ${boundary.length} modules outside them are imported`)
console.log(`stub: ${stub.length} modules; copy as they are: ${keep.length} modules which bring ${copyReach.size} files in; copy and cut at their own imports: ${adapt.length} modules`)
