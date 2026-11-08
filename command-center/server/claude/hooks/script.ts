/**
 * The hook script Command Center writes to `data/hooks/cc-hook.mjs` (ADR-009). Claude runs it for
 * every hook event on the machine. Until T12.04 gives it the endpoint call, it does nothing and
 * exits 0, so installing the hooks can never slow down or break a session.
 */
export const HOOK_SCRIPT = `process.exit(0)\n`
