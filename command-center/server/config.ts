/**
 * Settings that come from the environment (R-OS-4), read once at startup (R-OS-5), and the Node
 * version check (R-RUN-4). Both entries, server/main.ts and server/vite-plugin.ts, start here.
 */
import path from 'node:path'

export const MIN_NODE = '22.12.0'
export const DEFAULT_PORT = 5280

export interface Config {
  /** The command-center folder. */
  readonly appRoot: string
  /** Where the store and conversations live: `CC_DATA`, default `<appRoot>/data`. */
  readonly dataDir: string
  /** `CC_PORT`, default 5280. The dev server's `--port` wins over it. */
  readonly port: number
}

function parsePort(value: string | undefined): number {
  if (!value) return DEFAULT_PORT
  const port = /^\d+$/.test(value) ? Number(value) : NaN
  if (!(port >= 1 && port <= 65535)) throw new Error(`CC_PORT must be a whole number from 1 to 65535; it is "${value}".`)
  return port
}

/** Throws when `CC_PORT` is set to something that is not a port. */
export function loadConfig(appRoot: string, env: NodeJS.ProcessEnv = process.env): Config {
  return Object.freeze({
    appRoot,
    dataDir: env.CC_DATA ? path.resolve(env.CC_DATA) : path.join(appRoot, 'data'),
    port: parsePort(env.CC_PORT),
  })
}

/** The message to show when this Node is too old, or undefined when it is new enough. */
export function checkNode(version: string = process.versions.node): string | undefined {
  const [major, minor, patch] = version.split('.').map(Number)
  const [minMajor, minMinor, minPatch] = MIN_NODE.split('.').map(Number)
  const ok = major !== minMajor ? major > minMajor : minor !== minMinor ? minor > minMinor : patch >= minPatch
  if (!ok) return `Command Center needs Node 22.12 or newer; this is Node ${version}. Install it from nodejs.org.`
}

/** Stops the process with exit code 1 when this Node is too old. */
export function requireNode(version: string = process.versions.node, exit: (code: number) => never = process.exit): void {
  const message = checkNode(version)
  if (!message) return
  console.error(message)
  exit(1)
}
