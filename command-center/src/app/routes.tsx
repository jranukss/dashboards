import { lazy, Suspense } from 'react'
import { createBrowserRouter, createRoutesFromElements, Route } from 'react-router'
import { DueDates } from '../pages/DueDates.tsx'
import { GeneralTasks } from '../pages/GeneralTasks.tsx'
import { Home } from '../pages/Home.tsx'
import { Placeholder } from '../pages/Placeholder.tsx'
import { ProjectBoard } from '../pages/ProjectBoard.tsx'
import { ProjectContext } from '../pages/ProjectContext.tsx'
import { ProjectSessionsPage } from '../pages/ProjectSessionsPage.tsx'
import { Settings } from '../pages/Settings.tsx'
import { WeeklySync } from '../pages/WeeklySync.tsx'
import { GeneralConversations } from '../features/generalSessions/GeneralConversations.tsx'
import { NewConversationRoute, NewSessionRoute } from '../features/session/NewSessionPage.tsx'
import { SessionRoute } from '../features/session/SessionPage.tsx'
import { AppLayout } from './AppLayout.tsx'

// The design system gallery is dev only (its AppShell specimens are frames of the same route, ?shell=): in a build `import.meta.env.DEV` is false, so Vite drops it.
const DesignSystem = import.meta.env.DEV ? lazy(() => (location.search.startsWith('?shell=') ? import('../ds/gallery/ShellFrame.tsx') : import('../ds/gallery/Gallery.tsx'))) : null

/** The app's router. A data router, because `useBlocker` (the CLAUDE.md leave guard) works only under one; there are no loaders or actions. */
export const createAppRouter = () =>
  createBrowserRouter(
    createRoutesFromElements(
      <>
        <Route element={<AppLayout />}>
          <Route index element={<Home />} />
          <Route path="projects/:id" element={<ProjectBoard />} />
          <Route path="projects/:id/context" element={<ProjectContext />} />
          <Route path="projects/:id/sessions" element={<ProjectSessionsPage />} />
          <Route path="general" element={<GeneralTasks />} />
          <Route path="conversations" element={<GeneralConversations />} />
          <Route path="conversations/new" element={<NewConversationRoute />} />
          <Route path="due" element={<DueDates />} />
          <Route path="notebooks/weekly-sync" element={<WeeklySync />} />
          <Route path="sessions/new" element={<NewSessionRoute />} />
          <Route path="sessions/:id" element={<SessionRoute />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Placeholder title="Page not found" note="There is nothing at this address." />} />
        </Route>
        {DesignSystem && (
          <Route
            path="__ds"
            element={
              <Suspense>
                <DesignSystem />
              </Suspense>
            }
          />
        )}
      </>,
    ),
  )
