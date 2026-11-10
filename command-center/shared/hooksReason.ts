/** Why nothing was written to Claude's settings file, in the words the Machine row, the Banner and Settings use (R-CL-27). */
export const REASON = {
  invalid: "settings file isn't valid JSON",
  shape: "settings file isn't in the format Claude Code uses",
  unwritable: "settings file isn't writable",
  noHome: 'Claude CLI home not found',
  changed: 'settings file changed while Command Center was writing it',
} as const
