// T22.01 spike: a Vite plugin that lets Orca's chat files run straight from the read-only clone.
// Every import that leaves the chat's own folders (the cut) is answered by a stub generated from the real module's exports,
// or by a hand-written override in ./overrides/. Nothing is copied into the repository.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import ts from 'typescript'
import { walk } from '../../../scripts/orca-walk.mjs'
import { isAdapted, isLeftOut, LEFT_OUT_PREFIXES } from '../left-out.mjs'

const here = import.meta.dirname
export const ORCA = process.env.ORCA_CLONE
const SRC = join(ORCA, 'src')
const RENDERER = join(SRC, 'renderer/src')
const N = 'src/renderer/src/components/native-chat'
const OWN = [
  `${N}/`, 'src/renderer/src/components/ui/', 'src/shared/native-chat', 'src/shared/agent-session/',
  ...['bot-items', 'automation-run', 'slack-mirror', 'paired-server-asks', 'antigravity-auth', 'worker-approvals', 'worker-lifetime', 'NativeChatBot', 'NativeChatAutomation', 'NativeChatWebhook', 'NativeChatConnector', 'NativeChatGoogle', 'NativeChatSignInOffer', 'NativeChatClientAsk', 'NativeChatMemory', 'NativeChatHarness'].map((name) => `!${N}/${name}`),
  `!${N}/tools/pull-requests`, `!${N}/tools/tasks/dock`, `!${N}/queue/NativeChatWaitingAgentMail`
]
const overrides = new Map(
  readdirSync(join(here, 'overrides')).map((file) => [file.replace(/\.tsx?$/, '').split('__').join('/'), join(here, 'overrides', file)])
)
const rel = (file) => relative(ORCA, file).split(sep).join('/')
const own = (name) => OWN.some((prefix) => !prefix.startsWith('!') && name.startsWith(prefix)) && !OWN.some((prefix) => prefix.startsWith('!') && name.startsWith(prefix.slice(1)))

// Small leaf modules the chat imports are kept as they are: the walk from the "copy" targets of the classified boundary.
const classified = JSON.parse(readFileSync(join(here, '../renderer-boundary-cut-classified.json'), 'utf8'))
const copied = new Set()
for (const entry of classified.keep) for (const name of walk(ORCA, [entry.to], { stop: LEFT_OUT_PREFIXES }).list) copied.add(name)

const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.json']
function resolveFile(base) {
  const tries = [base, ...EXTENSIONS.map((extension) => base + extension), ...EXTENSIONS.map((extension) => join(base, 'index' + extension))]
  return tries.find((path) => existsSync(path) && statSync(path).isFile())
}

function exportsOf(file) {
  const text = readFileSync(file, 'utf8')
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const names = new Set()
  const exported = (node) => node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
  const isDefault = (node) => node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword)
  for (const node of source.statements) {
    if (ts.isExportDeclaration(node) && !node.isTypeOnly && node.exportClause && ts.isNamedExports(node.exportClause)) {
      for (const element of node.exportClause.elements) if (!element.isTypeOnly) names.add(element.name.text)
    } else if (ts.isExportAssignment(node)) names.add('default')
    else if (exported(node)) {
      if (ts.isVariableStatement(node)) for (const declaration of node.declarationList.declarations) if (ts.isIdentifier(declaration.name)) names.add(declaration.name.text)
      if ((ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) || ts.isEnumDeclaration(node)) && node.name) names.add(isDefault(node) ? 'default' : node.name.text)
      else if ((ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) && isDefault(node)) names.add('default')
    }
  }
  return [...names]
}

function stubSource(file) {
  const tsx = file.endsWith('.tsx')
  const lines = [`import { createContext } from 'react'`, `import { inert, inertComponent, inertHook } from '/@orca-inert'`]
  for (const name of exportsOf(file)) {
    const local = name === 'default' ? 'defaultExport' : name
    const value = /Context$/.test(name) ? 'createContext(undefined)' : /^use[A-Z]/.test(name) ? `inertHook('${name}')` : tsx && /^[A-Z][a-z]/.test(name) ? 'inertComponent' : `inert('${name}')`
    lines.push(`const ${local} = ${value}`)
    lines.push(name === 'default' ? 'export default defaultExport' : `export { ${local} }`)
  }
  return lines.join('\n')
}

export function orcaChat() {
  const packageRoots = [join(here, 'node_modules')]
  return {
    name: 'orca-chat-spike',
    enforce: 'pre',
    async resolveId(source, importer) {
      if (source === '/@orca-inert') return join(here, 'inert.ts')
      if (source.endsWith('xterm.css') || source.includes('@xterm')) return join(here, 'empty.css')
      const from = importer && !importer.startsWith('\0') ? importer.split('?')[0] : undefined
      const inOrca = from && resolve(from).startsWith(resolve(ORCA))
      if (source.startsWith('\0')) return undefined
      const inScratch = from && resolve(from).startsWith(resolve(here))
      if (inScratch && !source.startsWith('.') && !source.startsWith('@orca/') && !source.startsWith('/')) {
        for (const root of packageRoots) {
          const resolved = await this.resolve(source, join(root, '..', 'x.js'), { skipSelf: true })
          if (resolved) return resolved
        }
        return undefined
      }
      if (!inOrca) return undefined
      let target
      if (source.startsWith('@/') || source.startsWith('@renderer/')) target = resolveFile(join(RENDERER, source.slice(source.indexOf('/') + 1)))
      else if (source.startsWith('.')) target = resolveFile(resolve(dirname(from), source.split('?')[0]))
      else {
        for (const root of packageRoots) {
          const resolved = await this.resolve(source, join(root, '..', 'x.js'), { skipSelf: true })
          if (resolved) return resolved
        }
        return undefined
      }
      if (!target) return undefined
      const name = rel(target)
      const key = name.replace(/^src\//, '').replace(/^renderer\/src\//, '').replace(/\.tsx?$/, '')
      const override = overrides.get(key)
      if (override) return override
      if (own(name) || isAdapted(name) || (copied.has(name) && !isLeftOut(name)) || !/\.[jt]sx?$/.test(target)) return target
      return `\0orca-stub:${target}`
    },
    load(id) {
      if (id.startsWith('\0orca-stub:')) return stubSource(id.slice('\0orca-stub:'.length))
      return undefined
    }
  }
}
