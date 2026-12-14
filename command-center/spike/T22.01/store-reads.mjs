// T22.01 finding 2: which fields of Orca's app store the chat files read, by selector.
//   node spike/T22.01/store-reads.mjs <orca clone> <folder-prefix...>
// Counts, per store field: files that read it through a selector or getState(), and files that write it with setState.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'

const [root, ...prefixes] = process.argv.slice(2)
const SKIP = /\.(test|spec|fixture|stories)\.[tj]sx?$/
const files = []
const collect = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) collect(path)
    else if (/\.tsx?$/.test(name) && !SKIP.test(name)) files.push(path)
  }
}
for (const prefix of prefixes) collect(join(root, prefix))

const reads = new Map()
const writes = new Map()
const add = (map, field, file) => {
  const set = map.get(field) ?? new Set()
  set.add(file)
  map.set(field, set)
}
const isStore = (node) => ts.isIdentifier(node) && /^(useAppStore|useStore|appStore)$/.test(node.text)

for (const file of files) {
  const text = readFileSync(file, 'utf8')
  if (!/useAppStore/.test(text)) continue
  const name = relative(root, file).split('\\').join('/')
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const fieldsOfSelector = (fn) => {
    const param = fn.parameters[0]?.name
    const out = []
    if (!param) return out
    if (ts.isObjectBindingPattern(param)) return param.elements.map((element) => (element.propertyName ?? element.name).getText())
    const visit = (node) => {
      if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === param.getText()) out.push(node.name.text)
      else if (ts.isElementAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === param.getText()) out.push('[dynamic]')
      ts.forEachChild(node, visit)
    }
    visit(fn.body)
    return out
  }
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression
      if (isStore(callee)) {
        // useAppStore(selector) or useAppStore(useShallow(selector))
        let selector = node.arguments[0]
        if (selector && ts.isCallExpression(selector)) selector = selector.arguments[0]
        if (selector && (ts.isArrowFunction(selector) || ts.isFunctionExpression(selector))) fieldsOfSelector(selector).forEach((field) => add(reads, field, name))
        else if (selector) add(reads, '[named selector]', name)
        else add(reads, '[whole store]', name)
      } else if (ts.isPropertyAccessExpression(callee) && isStore(callee.expression) && callee.name.text === 'getState') {
        const parent = node.parent
        if (ts.isPropertyAccessExpression(parent)) add(reads, parent.name.text, name)
        else if (ts.isVariableDeclaration(parent) && ts.isObjectBindingPattern(parent.name)) parent.name.elements.forEach((element) => add(reads, (element.propertyName ?? element.name).getText(), name))
        else add(reads, '[getState() kept]', name)
      } else if (ts.isPropertyAccessExpression(callee) && isStore(callee.expression) && callee.name.text === 'setState') {
        const arg = node.arguments[0]
        if (arg && ts.isObjectLiteralExpression(arg)) arg.properties.forEach((property) => property.name && add(writes, property.name.getText(), name))
        else if (arg && (ts.isArrowFunction(arg) || ts.isFunctionExpression(arg))) {
          const body = ts.isParenthesizedExpression(arg.body) ? arg.body.expression : arg.body
          if (ts.isObjectLiteralExpression(body)) body.properties.forEach((property) => property.name && add(writes, property.name.getText(), name))
          else add(writes, '[computed]', name)
        } else add(writes, '[computed]', name)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
}
const print = (title, map) => {
  console.log(`${title} (${map.size} fields)`)
  for (const [field, set] of [...map].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]))) console.log(`  ${String(set.size).padStart(3)}  ${field}`)
}
console.log(`${files.length} files scanned`)
print('read', reads)
print('written with setState', writes)
