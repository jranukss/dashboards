import { useCallback, useEffect, useState } from 'react'
import { fetchClaudeMd } from './api.ts'

export interface FolderFacts {
  exists: boolean
  folderMissing: boolean
}

/**
 * What the project's folder holds, asked again when the tab comes back (Juan may have made the file or moved the
 * folder meanwhile) and whenever `refresh` is called (after this app wrote CLAUDE.md or changed the folder, T05.05).
 * `facts` is undefined until the first answer, and while the server does not answer.
 */
export function useFolderFacts(projectId: string | undefined): { facts: FolderFacts | undefined; refresh: () => void } {
  const [facts, setFacts] = useState<{ id: string; value: FolderFacts }>()
  const [asked, setAsked] = useState(0)
  const refresh = useCallback(() => setAsked((n) => n + 1), [])
  useEffect(() => {
    if (!projectId) return
    let current = true
    const ask = () =>
      fetchClaudeMd(projectId).then(
        ({ exists, folderMissing }) => current && setFacts({ id: projectId, value: { exists, folderMissing } }),
        () => {},
      )
    void ask()
    window.addEventListener('focus', ask)
    return () => {
      current = false
      window.removeEventListener('focus', ask)
    }
  }, [projectId, asked])
  return { facts: facts && facts.id === projectId ? facts.value : undefined, refresh }
}
