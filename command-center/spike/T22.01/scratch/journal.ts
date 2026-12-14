// T22.01 spike: one hand-written journal, as `agentSession.subscribe` would send it in its snapshot (shared/agent-session/agent-session-wire.ts):
// a question, Claude's text, a tool line, more text, and an approval that waits for an answer.
const turnScope = { kind: 'turn', turnItemId: 'turn-1' } as const
const base = { revision: 1, turnScope }

export const journalItems = [
  { itemId: 'turn-1', revision: 1, sequence: 1, observedAt: 1_700_000_000_000, turnScope: { kind: 'thread' }, body: { kind: 'turn', turnId: 'turn-1', state: 'running', userItemId: 'user-1', startedAt: 1_700_000_000_000 } },
  { ...base, itemId: 'user-1', sequence: 2, observedAt: 1_700_000_000_100, body: { kind: 'message', role: 'user', blocks: [{ type: 'text', text: 'Rename the helper in server/index.ts to startServer, then run the tests.' }] } },
  { ...base, itemId: 'reply-1', sequence: 3, observedAt: 1_700_000_001_000, body: { kind: 'message', role: 'assistant', state: 'completed', blocks: [{ type: 'text', text: 'I will look at the file first, then **rename** the function and its callers.' }] } },
  { ...base, itemId: 'tool-1', sequence: 4, observedAt: 1_700_000_002_000, body: { kind: 'tool-call', name: 'Read', callId: 'call-1', state: 'completed', input: { file_path: 'server/index.ts' }, output: { text: 'export function main() {}', truncated: false } } },
  { ...base, itemId: 'reply-2', sequence: 5, observedAt: 1_700_000_003_000, body: { kind: 'message', role: 'assistant', state: 'completed', blocks: [{ type: 'text', text: 'Found it. `main` is used in two places. I need to edit the file.' }] } },
  { ...base, itemId: 'approval-1', sequence: 6, observedAt: 1_700_000_004_000, body: { kind: 'approval', title: 'Edit server/index.ts', toolName: 'Edit', detail: 'Rename main to startServer', options: [{ id: 'allow', label: 'Allow', intent: 'allow_once' }, { id: 'deny', label: 'Deny', intent: 'reject_once' }], resolution: { state: 'pending', selectedOptionId: null, resolvedBy: null } } }
] as never[]
