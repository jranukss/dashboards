/**
 * The rule Claude offers with "Always allow", in words (C-PERM-6), from the permission updates the SDK suggests. The server
 * writes it into the receipt, the card shows it under its buttons; both read the same suggestions, so they say the same thing.
 */

/** Where Claude Code saves each destination. */
const SCOPE: Record<string, string> = {
  localSettings: "this folder's local Claude settings",
  projectSettings: "this folder's shared Claude settings",
  userSettings: 'your Claude settings for every project',
  session: 'this session only',
  cliArg: 'this session only',
}

const record = (value: unknown): Record<string, unknown> | undefined => (value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined)

function ruleOf(update: Record<string, unknown>): string[] {
  if (update.type === 'addRules' && update.behavior === 'allow' && Array.isArray(update.rules)) {
    return update.rules.flatMap((raw) => {
      const rule = record(raw)
      const tool = typeof rule?.toolName === 'string' ? rule.toolName : undefined
      if (!tool) return []
      const content = typeof rule?.ruleContent === 'string' && rule.ruleContent ? rule.ruleContent : undefined
      return [content === undefined ? tool : tool === 'Bash' ? content : `${tool}: ${content}`]
    })
  }
  if (update.type === 'addDirectories' && Array.isArray(update.directories)) {
    const folders = update.directories.filter((d): d is string => typeof d === 'string' && !!d)
    return folders.length ? [`Access to ${folders.join(', ')}`] : []
  }
  return []
}

/** The first suggestion that says something Juan can read: what it allows and where it is saved. Undefined when there is none. */
export function ruleWords(suggestions: readonly unknown[]): { rule: string; scope: string } | undefined {
  for (const raw of suggestions) {
    const update = record(raw)
    if (!update) continue
    const rules = ruleOf(update)
    if (rules.length) return { rule: rules.join(', '), scope: SCOPE[String(update.destination)] ?? SCOPE.session! }
  }
  return undefined
}
