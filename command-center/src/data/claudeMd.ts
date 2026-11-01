import { useEffect, useState } from 'react'
import { fetchClaudeMd } from './api.ts'

export interface FolderFacts {
  exists: boolean
  folderMissing: boolean
}

/**
 * What the project's folder holds, asked again when the tab comes back (Juan may have made the file or moved the
 * folder meanwhile). Undefined until the first answer, and while the server does not answer.
 */
export function useFolderFacts(projectId: string | undefined): FolderFacts | undefined {
  const [facts, setFacts] = useState<{ id: string; value: FolderFacts }>()
  useEffect(() => {
    if (!projectId) return
    let current = true
    const ask = () => fetchClaudeMd(projectId).then((value) => current && setFacts({ id: projectId, value }), () => {})
    void ask()
    window.addEventListener('focus', ask)
    return () => {
      current = false
      window.removeEventListener('focus', ask)
    }
  }, [projectId])
  return facts && facts.id === projectId ? facts.value : undefined
}
