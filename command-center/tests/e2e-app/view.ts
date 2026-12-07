import { expect } from '@playwright/test'
import type { App } from './launch.ts'

/**
 * Puts a session in the terminal view, as the View switch does, which also starts its terminal. The terminal socket only opens a
 * terminal for a session that is in that view (T17.09), so the specs that talk to the socket directly start from here.
 */
export async function switchToTerminal(app: App, sessionId: string) {
  const origin = `http://127.0.0.1:${app.helperPort}`
  const response = await fetch(`${origin}/api/sessions/${sessionId}/view`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ to: 'terminal' }) })
  expect(response.status, await response.clone().text()).toBe(200)
}
