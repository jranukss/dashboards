/**
 * The environment of every `claude` process the app starts (ADR-014, architecture §5.3): the v1 child
 * environment, plus no API key or token, so the CLI always uses Juan's own login (TQ-017 = A).
 */
import { childEnv } from '../../host/processes.ts'

/** Variables that carry a credential on their own. */
const SECRETS = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN']
const CUSTOM_HEADERS = 'ANTHROPIC_CUSTOM_HEADERS'
const AUTH_HEADER = /^\s*(authorization|proxy-authorization|x-api-key)\s*:/im

/**
 * `base` without the Claude Code markers, `ELECTRON_RUN_AS_NODE`, the API-key variables, and `ANTHROPIC_CUSTOM_HEADERS` when it holds an
 * auth header. Names match in any letter case on Windows, where the environment is case-insensitive.
 */
export function claudeEnv(base: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): NodeJS.ProcessEnv {
  const same = (key: string, name: string) => (platform === 'win32' ? key.toUpperCase() === name : key === name)
  const out: NodeJS.ProcessEnv = {}
  for (const [key, value] of Object.entries(childEnv(base, platform))) {
    if (SECRETS.some((name) => same(key, name))) continue
    if (same(key, CUSTOM_HEADERS) && value !== undefined && AUTH_HEADER.test(value)) continue
    out[key] = value
  }
  return out
}
