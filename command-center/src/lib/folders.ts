import type { GitState } from '../state/types'

/**
 * Folder inspection. In the real app the server runs `git rev-parse`, `git remote get-url origin`,
 * `git status --porcelain` and `gh pr list` in the folder, and lists context files on disk.
 * Here it is simulated from the path so the UI can be exercised.
 */

export const folderName = (path: string) => path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? path

/** Folders Claude has already worked in. The real list comes from ~/.claude/projects. */
export const RECENT_FOLDERS = [
  'C:\\Users\\Juan Ramirez\\code\\mobile-app',
  'C:\\Users\\Juan Ramirez\\code\\infra',
  'C:\\Users\\Juan Ramirez\\Documents\\research',
  'C:\\Users\\Juan Ramirez\\Documents\\dashboards',
  'C:\\Users\\Juan Ramirez\\code\\client-portal',
]

const NOT_REPO = /(personal|notes|research|docs|inbox|desktop|downloads)/i

export function inspectFolder(path: string, now = Date.now()): GitState {
  const name = folderName(path)
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  if (NOT_REPO.test(path)) {
    return { isRepo: false, defaultBranch: '', currentBranch: '', dirtyFiles: 0, contextFiles: ['README.md'], branches: [], prs: [], commits: [] }
  }
  return {
    isRepo: true,
    defaultBranch: 'main',
    currentBranch: 'main',
    remote: `github.com/juanramirez/${slug}`,
    dirtyFiles: 0,
    contextFiles: ['README.md', 'package.json'],
    branches: [{ name: 'main', ahead: 0, behind: 0, updatedAt: now - 2 * 86_400_000 }],
    prs: [],
    commits: [{ sha: sha(), message: 'Initial commit', at: now - 2 * 86_400_000, branch: 'main', author: 'you' }],
  }
}

export const sha = () => Math.random().toString(16).slice(2, 9)

export const branchFor = (title: string) =>
  'claude/' + title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28).replace(/-$/, '')
