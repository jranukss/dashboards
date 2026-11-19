/**
 * The Content-Security-Policy on HTML responses (T14.02). The page runs in Electron's window and in
 * the browser test harness; either way it loads only from its own origin and talks to its own server.
 * `ws://127.0.0.1:*` is for Vite's HMR socket in development.
 */
import type { ServerResponse } from 'node:http'

export const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self' ws://127.0.0.1:*"

/** Vite's dev server puts an inline script (the React refresh preamble) in index.html, and its reconnect ping runs in a blob worker. */
export const DEV_CSP = `${CSP}; script-src 'self' 'unsafe-inline'; worker-src 'self' blob:`

/** Sets the policy on an HTML response; `dev` is for pages served by Vite. */
export function setCsp(res: Pick<ServerResponse, 'setHeader'>, dev = false) {
  res.setHeader('content-security-policy', dev ? DEV_CSP : CSP)
}
