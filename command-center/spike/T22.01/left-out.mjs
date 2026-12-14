// Areas Juan's decisions leave out (ADR-023 "The cut"): the first import that reaches one is stubbed.
export const LEFT_OUT = [
  'components/bots', 'shared/bots', 'lib/bot', 'shared/connectors', 'shared/automations', 'components/automations', 'shared/orchestration',
  'runtime/agent-orchestration', 'shared/remote-runtime', 'runtime/hosts', 'runtime/hosted-terminals', 'components/terminal-pane', 'lib/terminal',
  'components/editor', 'lib/browser', 'components/browser-pane', 'shared/browser', 'components/right-sidebar', 'components/tab-bar', 'components/tab-group',
  'shared/worktree', 'lib/workspace', 'store/workspaces', 'store/terminals', 'components/sidebar', 'components/status-bar', 'components/provider-accounts',
  'runtime/provider-accounts', 'components/agent/', 'components/agent-cli-update', 'components/agent-session-continuation', 'components/native-chat-recovery',
  'shared/agent-launch', 'components/github', 'shared/github', 'shared/source-control', 'lib/work-items', 'components/artifacts', 'components/machine-identity',
  'components/wsl-host-mark', 'components/managed-runtime', 'components/settings', 'lib/files', 'components/file-actions',
  'components/dictation', 'shared/terminal', 'runtime/rpc', 'runtime/native-chat', 'lib/agent-session', 'app-shell', 'runtime/files', 'runtime/agent-status'
]

// Modules outside the chat that it needs to work and that reach the rest of Orca's app: copied, with their own imports of
// the app (store, runtime, files) cut at the next step. Markdown, links, the dark-theme read and the icons.
export const ADAPT = ['components/comment-markdown', 'components/link-actions', 'hooks/theme', 'components/icons']

export function isAdapted(path) {
  const where = path.replace('src/renderer/src/', '').replace('src/', '')
  return ADAPT.some((prefix) => where.startsWith(prefix))
}

/** True for a path (from the clone's root) inside an area the chat does not take. */
export function isLeftOut(path) {
  const where = path.replace('src/renderer/src/', '').replace('src/', '')
  return LEFT_OUT.some((prefix) => where.startsWith(prefix))
}

/** The same areas as path prefixes from the clone's root, for a walk that treats them as leaves (`--stop`). */
export const LEFT_OUT_PREFIXES = LEFT_OUT.flatMap((prefix) => [`src/renderer/src/${prefix}`, `src/${prefix}`])
