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
  /** Where the store and conversations live: `CC_DATA`, default `<appRoot>/data` (the app gives its helper `<userData>/data`). */
  readonly dataDir: string
  /** `CC_V1_DATA`: the v1 data folder to copy into `dataDir` once, when `dataDir` has no store (T14.04). */
  readonly v1Dir?: string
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
    v1Dir: env.CC_V1_DATA ? path.resolve(env.CC_V1_DATA) : undefined,
    port: parsePort(env.CC_PORT),
  })
}

/**
 * The environment main hands to the helper (ADR-020; the helper never calls Electron). `CC_DATA` wins when
 * it is set, and then no v1 folder is assumed. Otherwise the data folder is `<userData>/data`, and v1's
 * data is the `data/` folder of the app folder unless `CC_V1_DATA` names another.
 */
export function helperEnv(userDataDir: string, appRoot: string, env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  if (env.CC_DATA) return env
  return { ...env, CC_DATA: path.join(userDataDir, 'data'), CC_V1_DATA: env.CC_V1_DATA || path.join(appRoot, 'data') }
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
