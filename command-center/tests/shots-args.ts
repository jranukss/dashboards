export interface ShotsArgs {
  route: string
  dark: boolean
  narrow: boolean
  /** File name without the extension: <route-slug>[-dark][-narrow]. */
  slug: string
}

const FLAGS = ['--dark', '--narrow']

/**
 * Reads `npm run shots -- <route> [--dark] [--narrow]`. Throws a message for the user when the
 * arguments cannot be what they meant, so the script never writes a screenshot of the wrong thing.
 *
 * Windows PowerShell drops the `--`, so npm keeps the flags for itself; it then passes them on as
 * `npm_config_dark` and `npm_config_narrow`, which are read here too.
 */
export function parseShotsArgs(argv: string[], env: Record<string, string | undefined>): ShotsArgs {
  const unknown = argv.filter((a) => a.startsWith('-') && !FLAGS.includes(a))
  if (unknown.length) throw new Error(`Unknown option ${unknown.join(', ')}. Usage: npm run shots -- <route> [--dark] [--narrow]`)

  const routes = argv.filter((a) => !a.startsWith('-'))
  if (routes.length > 1) throw new Error(`Give one route, not ${routes.length}: ${routes.join(', ')}`)
  const given = routes[0] ?? '/'
  if (given.startsWith('//') || given.includes('://')) {
    throw new Error(`"${given}" is not a route on this app. Give a path such as /__ds.`)
  }
  if (/^[A-Za-z]:/.test(given) || given.includes('\\')) {
    const gitBash = /[/\\]Git[/\\]/i.test(given)
    throw new Error(
      `"${given}" is a file path, not a route. Routes start with / (for example /__ds).` +
        (gitBash
          ? ' Git Bash rewrites a leading / into its install folder: run with MSYS_NO_PATHCONV=1, or give the route without its leading slash (for example __ds, or nothing for /).'
          : ''),
    )
  }
  const route = given.startsWith('/') ? given : `/${given}`

  const dark = argv.includes('--dark') || env.npm_config_dark === 'true'
  const narrow = argv.includes('--narrow') || env.npm_config_narrow === 'true'
  const base = route.replace(/[^A-Za-z0-9_]+/g, '-').replace(/^-|-$/g, '') || 'root'
  return { route, dark, narrow, slug: `${base}${dark ? '-dark' : ''}${narrow ? '-narrow' : ''}` }
}
