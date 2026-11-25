/**
 * The hook script Command Center writes to `data/hooks/cc-hook.mjs` (ADR-009). Claude runs it for
 * every hook event on the machine, so it must never slow a session down or break it:
 *
 * - It reads `config.json {port, token}` beside it and Claude's JSON payload on stdin.
 * - It picks six fields and sends only those, plus two derived ones for a terminal session (T17.03): `cc_app_session`, the
 *   `CC_APP_SESSION` variable the app's terminal sets, and `tool`, the tool named by a permission prompt's message. `prompt`, `last_assistant_message`, `message` and every
 *   other key hold conversation text or things we do not use, and are dropped here, so they never
 *   reach the server or a log (R-OS-51).
 * - It POSTs them to `/api/hooks` with the token, gives up after 700 ms, prints nothing and always
 *   exits 0, also on a payload that is not JSON and when Command Center is not running.
 *
 * The template holds no backtick or dollar-brace, so it is written as it stands.
 */
export const HOOK_FIELDS = ['hook_event_name', 'session_id', 'cwd', 'transcript_path', 'notification_type', 'source'] as const

/** Claude waits for the hook, so the script leaves well inside the 1 s budget. */
export const HOOK_ABORT_MS = 700

export const HOOK_SCRIPT = `// Written by Command Center. Reports Claude Code hook events to it; picks six fields, prints nothing, always exits 0.
import { readFileSync } from 'node:fs'
import { request } from 'node:http'

const FIELDS = ${JSON.stringify(HOOK_FIELDS)}
const TOOL = /permission to use ([\\w.:-]+)(?:\\s|$)/
const quit = () => process.exit(0)
setTimeout(quit, ${HOOK_ABORT_MS})

let input = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (chunk) => (input += chunk))
process.stdin.on('error', quit)
process.stdin.on('end', () => {
  try {
    const payload = JSON.parse(input)
    const picked = {}
    for (const key of FIELDS) if (typeof payload[key] === 'string') picked[key] = payload[key]
    const app = process.env.CC_APP_SESSION
    if (app) picked.cc_app_session = app
    const tool = payload.notification_type === 'permission_prompt' && typeof payload.message === 'string' ? TOOL.exec(payload.message.split('\\n')[0])?.[1] : undefined
    if (tool) picked.tool = tool.slice(0, 80)
    const { port, token } = JSON.parse(readFileSync(new URL('./config.json', import.meta.url), 'utf8'))
    const body = JSON.stringify(picked)
    const req = request({ host: '127.0.0.1', port, path: '/api/hooks', method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body), 'x-cc-hook-token': token } }, (res) => {
      res.resume()
      res.on('end', quit)
    })
    req.on('error', quit)
    req.end(body)
  } catch {
    quit()
  }
})
`
