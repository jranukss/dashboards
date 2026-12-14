// Walks imports from entry files in a source tree (built for the Orca clone, ADR-023) and prints
// how far the chat reaches: files, lines, areas and packages, runtime imports and type-only imports apart.
//
//   node scripts/orca-walk.mjs <root> <entry...> [--json] [--files] [--stop <path-prefix>...]
//
// Entries are relative to <root>; a folder stands for every source file under it. Test, fixture and story files are never followed (ADR-023).
// `--stop` lists path prefixes (relative to <root>) that are counted as leaves: the walk reaches
// them but does not read their imports. It is how a cut is measured before a stub exists.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const EXTENSIONS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.json']
const ALIASES = [
  ['@renderer/', 'src/renderer/src/'],
  ['@/', 'src/renderer/src/']
]
const SKIPPED = /(\.(test|spec|fixture|stories|bench)\.[cm]?[jt]sx?$)|(\/__tests__\/)|(\/__fixtures__\/)|(\/__mocks__\/)/

function scriptKind(file) {
  if (file.endsWith('.tsx')) return ts.ScriptKind.TSX
  if (file.endsWith('.jsx')) return ts.ScriptKind.JSX
  if (/\.[cm]?js$/.test(file)) return ts.ScriptKind.JS
  return ts.ScriptKind.TS
}

function importedNames(clause) {
  if (!clause) return []
  const names = clause.name ? ['default'] : []
  const bindings = clause.namedBindings
  if (bindings && ts.isNamespaceImport(bindings)) names.push('*')
  else if (bindings) for (const element of bindings.elements) names.push((element.propertyName ?? element.name).text)
  return names
}

function exportedNames(clause) {
  if (!clause || !ts.isNamedExports(clause)) return ['*']
  return clause.elements.map((element) => (element.propertyName ?? element.name).text)
}

function allTypeSpecifiers(clause) {
  if (!clause) return false
  if (clause.isTypeOnly) return true
  if (clause.name) return false
  const bindings = clause.namedBindings
  if (!bindings || !ts.isNamedImports(bindings)) return false
  return bindings.elements.length > 0 && bindings.elements.every((element) => element.isTypeOnly)
}

/** Returns `{ specifier, typeOnly }` for every static or dynamic import in the source text. */
export function readImports(text, file) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, scriptKind(file))
  const found = []
  let globs = 0
  const visit = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      found.push({ specifier: node.moduleSpecifier.text, typeOnly: allTypeSpecifiers(node.importClause), names: importedNames(node.importClause) })
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.exportClause
      const typeOnly =
        node.isTypeOnly ||
        (clause !== undefined && ts.isNamedExports(clause) && clause.elements.length > 0 && clause.elements.every((element) => element.isTypeOnly))
      found.push({ specifier: node.moduleSpecifier.text, typeOnly, names: exportedNames(clause) })
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference) && ts.isStringLiteral(node.moduleReference.expression)) {
      found.push({ specifier: node.moduleReference.expression.text, typeOnly: node.isTypeOnly })
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
      found.push({ specifier: node.argument.literal.text, typeOnly: true })
    } else if (ts.isCallExpression(node)) {
      const callee = node.expression
      const [first] = node.arguments
      if (first && ts.isStringLiteralLike(first)) {
        if (callee.kind === ts.SyntaxKind.ImportKeyword) found.push({ specifier: first.text, typeOnly: false })
        else if (ts.isIdentifier(callee) && callee.text === 'require') found.push({ specifier: first.text, typeOnly: false })
      }
      if (ts.isPropertyAccessExpression(callee) && callee.name.text === 'glob' && ts.isMetaProperty(callee.expression)) globs += 1
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return { imports: found, globs }
}

function isFile(path) {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

function resolveSpecifier(root, from, specifier) {
  const bare = specifier.split('?')[0]
  let base
  if (bare.startsWith('.')) base = resolve(dirname(from), bare)
  else {
    const alias = ALIASES.find(([prefix]) => bare.startsWith(prefix))
    if (!alias) return undefined
    base = join(root, alias[1], bare.slice(alias[0].length))
  }
  const stem = base.replace(/\.(js|jsx|mjs|cjs)$/, '')
  const tries = [base, ...EXTENSIONS.map((extension) => base + extension), ...EXTENSIONS.map((extension) => stem + extension), ...EXTENSIONS.map((extension) => join(base, 'index' + extension))]
  return tries.find(isFile)
}

function packageOf(specifier) {
  const bare = specifier.split('?')[0]
  if (bare.startsWith('.') || ALIASES.some(([prefix]) => bare.startsWith(prefix))) return undefined
  if (bare.startsWith('node:')) return bare
  const parts = bare.split('/')
  return bare.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
}

export function areaOf(rel) {
  const parts = rel.split('/')
  if (parts[0] === 'src' && parts[1] === 'renderer' && parts[2] === 'src') return ['renderer', parts[3] ?? ''].filter(Boolean).join('/')
  if (parts[0] === 'src') return parts.slice(1, 3).join('/')
  return parts.slice(0, 2).join('/')
}

/** A folder entry stands for every source file under it (tests and fixtures excluded). */
function expandEntry(path) {
  if (!existsSync(path) || !statSync(path).isDirectory()) return [path]
  return readdirSync(path, { withFileTypes: true }).flatMap((item) => {
    const child = join(path, item.name)
    if (item.isDirectory()) return expandEntry(child)
    return /\.[cm]?[jt]sx?$/.test(item.name) && !SKIPPED.test(child.split(sep).join('/')) ? [child] : []
  })
}

/** `own` prefixes name what is kept; one that starts with `!` takes a path back out of it. */
function isOwn(own, name) {
  return own.some((prefix) => !prefix.startsWith('!') && name.startsWith(prefix)) && !own.some((prefix) => prefix.startsWith('!') && name.startsWith(prefix.slice(1)))
}

const parsed = new Map()

function importsOf(file) {
  let found = parsed.get(file)
  if (!found) {
    const text = readFileSync(file, 'utf8')
    found = { lines: text.length === 0 ? 0 : text.split('\n').length, ...(/\.[cm]?[jt]sx?$/.test(file) ? readImports(text, file) : { imports: [], globs: 0 }) }
    parsed.set(file, found)
  }
  return found
}

/**
 * Walks from the entries. `typeOnly: false` follows runtime imports only; `true` follows every import.
 * `own` (path prefixes) makes every file outside them a leaf and records the edges that leave them in `edges`.
 */
export function walk(root, entries, { typeOnly = false, stop = [], own } = {}) {
  const absRoot = resolve(root)
  const seen = new Map()
  const packages = new Map()
  const unresolved = []
  const edges = []
  let globs = 0
  const queue = entries.flatMap((entry) => expandEntry(resolve(absRoot, entry)))
  const rel = (file) => relative(absRoot, file).split(sep).join('/')
  while (queue.length > 0) {
    const file = queue.pop()
    if (seen.has(file)) continue
    const name = rel(file)
    if (!existsSync(file)) {
      unresolved.push(name)
      continue
    }
    const { lines: size, imports, globs: count } = importsOf(file)
    seen.set(file, size)
    if (stop.some((prefix) => name.startsWith(prefix)) || (own && !isOwn(own, name))) continue
    globs += count
    for (const { specifier, typeOnly: isType, names } of imports) {
      if (isType && !typeOnly) continue
      const pkg = packageOf(specifier)
      if (pkg) {
        packages.set(pkg, (packages.get(pkg) ?? 0) + 1)
        continue
      }
      const target = resolveSpecifier(absRoot, file, specifier)
      if (!target) {
        if (!/\.(css|svg|png|woff2?|json|wasm|node)(\?|$)/.test(specifier)) unresolved.push(`${name} -> ${specifier}`)
        continue
      }
      if (SKIPPED.test(rel(target))) continue
      if (own && !isOwn(own, rel(target))) edges.push({ from: name, to: rel(target), typeOnly: isType, names: names ?? [] })
      if (!seen.has(target)) queue.push(target)
    }
  }
  const areas = new Map()
  let lines = 0
  for (const [file, count] of seen) {
    lines += count
    const area = areaOf(rel(file))
    const entry = areas.get(area) ?? { files: 0, lines: 0 }
    entry.files += 1
    entry.lines += count
    areas.set(area, entry)
  }
  return { files: seen.size, lines, areas, packages, unresolved, globs, edges, list: [...seen.keys()].map(rel).sort() }
}

/** Groups the edges that leave the owned prefixes by target file: who imports it and how much it drags in. */
export function boundary(root, result) {
  const targets = new Map()
  for (const { from, to, typeOnly, names } of result.edges) {
    const entry = targets.get(to) ?? { to, importers: new Set(), names: new Set(), runtime: 0, typeOnly: 0 }
    entry.importers.add(from)
    for (const name of names) entry.names.add(name)
    entry[typeOnly ? 'typeOnly' : 'runtime'] += 1
    targets.set(to, entry)
  }
  return [...targets.values()]
    .map((entry) => ({ to: entry.to, importers: entry.importers.size, runtime: entry.runtime, typeOnly: entry.typeOnly, reach: walk(root, [entry.to]).files, names: [...entry.names].sort(), importerList: [...entry.importers].sort(), sample: [...entry.importers].slice(0, 3) }))
    .sort((a, b) => b.reach - a.reach)
}

function summarise(label, result) {
  const lines = [`${label}: ${result.files} files, ${result.lines} lines, ${result.packages.size} packages, ${result.globs} import.meta.glob, ${result.unresolved.length} unresolved`]
  lines.push('  areas (files, lines):')
  for (const [area, { files, lines: count }] of [...result.areas].sort((a, b) => b[1].files - a[1].files)) lines.push(`    ${String(files).padStart(5)} ${String(count).padStart(8)}  ${area}`)
  lines.push(`  packages: ${[...result.packages.keys()].sort().join(', ')}`)
  return lines.join('\n')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const list = (name) => args.find((arg) => arg.startsWith(`${name}=`))?.slice(name.length + 1).split(',').filter(Boolean)
  const flags = new Set(args.filter((arg) => arg === '--json' || arg === '--files'))
  const [root, ...entries] = args.filter((arg) => !arg.startsWith('--'))
  if (!root || entries.length === 0) {
    console.error('usage: node scripts/orca-walk.mjs <root> <entry...> [--json] [--files] [--stop=<prefix,...>] [--own=<prefix,...>]')
    process.exit(2)
  }
  const stop = list('--stop') ?? []
  const own = list('--own')
  const runtime = walk(root, entries, { typeOnly: false, stop, own })
  if (own) {
    const leaving = boundary(root, runtime)
    if (flags.has('--json')) console.log(JSON.stringify({ owned: own, filesReached: runtime.files, boundary: leaving }, null, 1))
    else {
      console.log(`${runtime.files} files reached; owned prefixes: ${own.join(', ')}`)
      console.log('target (importers, runtime/type-only edges, files the target reaches at run time)')
      for (const entry of leaving) console.log(`${entry.to}  (${entry.importers}, ${entry.runtime}/${entry.typeOnly}, ${entry.reach})  e.g. ${entry.sample.join(' ')}`)
    }
  } else {
    const all = walk(root, entries, { typeOnly: true, stop })
    if (flags.has('--json')) {
      const plain = (result) => ({ ...result, areas: Object.fromEntries(result.areas), packages: Object.fromEntries(result.packages), edges: undefined })
      console.log(JSON.stringify({ runtime: plain(runtime), withTypes: plain(all) }, null, 2))
    } else {
      console.log(summarise('runtime imports', runtime))
      console.log(summarise('runtime and type-only imports', all))
      if (flags.has('--files')) console.log(runtime.list.join('\n'))
    }
  }
}

