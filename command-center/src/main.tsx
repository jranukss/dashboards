import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// The design system gallery is dev only (its AppShell specimens are frames of the same route, ?shell=): in a build `import.meta.env.DEV` is false, so Vite drops it.
const Gallery = import.meta.env.DEV && location.pathname === '/__ds' ? lazy(() => (location.search.startsWith('?shell=') ? import('./ds/gallery/ShellFrame.tsx') : import('./ds/gallery/Gallery.tsx'))) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {Gallery ? (
      <Suspense>
        <Gallery />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)
