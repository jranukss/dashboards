/** The Sidebar row a path belongs to: a page id, the notebook id, a project id or `settings`. */
export function activeId(pathname: string): string | undefined {
  const project = /^\/projects\/([^/]+)(?:\/(?:context|sessions))?\/?$/.exec(pathname)
  if (project) return decodeURIComponent(project[1])
  const pages: Record<string, string> = { '/': 'home', '/due': 'due', '/general': 'general', '/conversations': 'conversations', '/conversations/new': 'conversations', '/notebooks/weekly-sync': 'weekly-sync', '/settings': 'settings' }
  return pages[pathname.replace(/(.)\/$/, '$1')]
}
