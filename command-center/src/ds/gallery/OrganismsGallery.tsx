import { Button } from '../atoms/Button'
import { Tag } from '../atoms/Tag'
import { Banner } from '../organisms/Banner'
import { PageHeader } from '../organisms/PageHeader'
import { ProjectCard } from '../organisms/ProjectCard'
import { Sidebar, type SidebarProject } from '../organisms/Sidebar'
import { projectColors } from '../model'
import { Section, State } from './parts'

const none = () => {}
const here = '#ds-sidebar'
const projects: SidebarProject[] = [
  { id: 'acme', name: 'Acme portal', color: 'teal', count: 5, href: here },
  { id: 'globex', name: 'Globex billing', color: 'rose', count: 12, href: here },
  { id: 'playground', name: 'Playground', color: 'green', count: 0, href: here },
]
const archived: SidebarProject[] = [
  { id: 'initech', name: 'Initech reports', color: 'amber', href: here },
  { id: 'umbrella', name: 'Umbrella docs', color: 'violet', href: here },
]
const many: SidebarProject[] = Array.from({ length: 24 }, (_, i) => ({ id: `p${i}`, name: `Project ${String(i + 1).padStart(2, '0')}`, color: projectColors[i % projectColors.length], count: i % 7, href: here }))
const pages = (due?: { meta: number; metaTone?: 'danger' }) =>
  [
    { id: 'home', label: 'Home', icon: 'home' as const, href: here },
    { id: 'due', label: 'Due dates', icon: 'calendar' as const, href: here, ...due },
    { id: 'general', label: 'General tasks', icon: 'list' as const, meta: 3, href: here },
  ]
const notebooks = [{ id: 'weekly', label: 'Weekly sync notes', href: here }]
const ok = [{ label: 'Claude CLI 2.1', ok: true, href: here }, { label: 'Calendar connected', ok: true, href: here }]
const longPath = 'C:\\Users\\Juan Ramirez\\Documents\\clients\\acme-enterprise\\services\\billing\\command-center-playground-with-a-long-folder-name'
const longName = 'Customer single sign-on migration for the Acme enterprise portal and billing'

/** The T03.07 organisms: Sidebar, PageHeader, ProjectCard, Banner, each in every state. */
export function OrganismsGallery() {
  return (
    <>
      <Section id="ds-sidebar" title="Sidebar">
        <State label="Active row (aria-current), project counts read with their meaning, Due dates red with an alert icon when something is overdue, Archived projects closed, Settings at the bottom, connected status lines. The nav is named Main, so only this one is live; the other specimens below are inert to keep one landmark with that name.">
          <div className="ds-gallery__sidebars">
            <div className="ds-gallery__rail ds-gallery__rail--tall">
              <Sidebar active="acme" nav={pages({ meta: 2, metaTone: 'danger' })} notebooks={notebooks} projects={projects} archived={archived} settingsHref={here} status={ok} onNewProject={none} />
            </div>
          </div>
        </State>
        <State label="Archived projects open (aria-expanded true), Due dates count hidden at zero, and the Weekly sync notes row active">
          <div className="ds-gallery__sidebars" inert>
            <div className="ds-gallery__rail ds-gallery__rail--tall">
              <Sidebar active="weekly" nav={pages()} notebooks={notebooks} projects={projects} archived={archived} archivedOpen settingsHref={here} status={ok} />
            </div>
          </div>
        </State>
        <State label="Claude CLI off (a quiet grey dot and the words), Settings active">
          <div className="ds-gallery__sidebars" inert>
            <div className="ds-gallery__rail ds-gallery__rail--tall">
              <Sidebar active="settings" nav={pages({ meta: 1, metaTone: 'danger' })} projects={projects.slice(0, 2)} settingsHref={here} status={[{ label: 'Claude CLI not found', ok: false, href: here }, { label: 'Calendar not connected', ok: false, href: here }]} />
            </div>
          </div>
        </State>
        <State label="Many projects (the sidebar scrolls inside its column) and long names cut with an ellipsis, the full name in the tooltip">
          <div className="ds-gallery__sidebars" inert>
            <div className="ds-gallery__rail ds-gallery__rail--scroll">
              <Sidebar active="p03" nav={pages()} projects={[{ id: 'long', name: longName, color: 'violet', count: 12, href: here }, ...many]} settingsHref={here} status={ok} />
            </div>
          </div>
        </State>
      </Section>

      <Section id="ds-pageheader" title="PageHeader">
        <State label="Default: breadcrumb (last item aria-current), project mark, title, meta with the folder and a CLAUDE.md tag, actions. A real page has one h1; the gallery shows several">
          <div className="ds-gallery__heads">
            <PageHeader
              crumbs={[{ label: 'Home', href: '#ds-pageheader' }, { label: 'Projects', href: '#ds-pageheader' }, { label: 'Playground' }]}
              title="Playground"
              color="green"
              meta={
                <>
                  <span className="mono-sm cc-head__path" title="C:\code\playground">C:\code\playground</span>
                  <Tag tone="outline" mono icon="plus">CLAUDE.md</Tag>
                </>
              }
              actions={
                <>
                  <Button variant="primary" icon="plus">Add task</Button>
                  <Button icon="archive">Archive</Button>
                </>
              }
            />
          </div>
        </State>
        <State label="Home: size xl, an eyebrow line and no mark">
          <div className="ds-gallery__heads">
            <PageHeader size="xl" eyebrow="Monday, 26 October" title="Good morning, Juan" meta="2 questions are waiting for you." />
          </div>
        </State>
        <State label="Archived project: faded mark and title, no actions (inert: a second Breadcrumb nav would repeat the first one's name)">
          <div className="ds-gallery__heads" inert>
            <PageHeader faded color="amber" crumbs={[{ label: 'Home', href: '#ds-pageheader' }, { label: 'Archived projects' }]} title="Initech reports" meta={<span className="mono-sm">C:\code\initech-reports</span>} />
          </div>
        </State>
        <State label="Long title wraps; a long path stops with an ellipsis and keeps the full path in the tooltip">
          <div className="ds-gallery__heads">
            <PageHeader
              color="violet"
              title={longName}
              meta={<span className="mono-sm cc-head__path" title={longPath}>{longPath}</span>}
              actions={<Button variant="primary" icon="plus">Add task</Button>}
            />
          </div>
        </State>
        <State label="Narrow (a viewport under 640 px): the actions go below the title (inert, for the same reason)">
          <div className="ds-gallery__heads ds-gallery__heads--narrow" inert>
            <PageHeader
              crumbs={[{ label: 'Home', href: '#ds-pageheader' }, { label: 'Acme portal' }]}
              title="Acme portal"
              color="teal"
              actions={
                <>
                  <Button variant="primary" icon="plus">Add task</Button>
                  <Button icon="archive">Archive</Button>
                </>
              }
            />
          </div>
        </State>
      </Section>

      <Section id="ds-projectcard" title="ProjectCard">
        <State label="Default (a link named by its name, folder and summary) and hover (raised); Tab shows the focus ring">
          <div className="ds-gallery__cards">
            <ProjectCard name="Acme portal" color="teal" path="clients\acme-portal" fullPath="C:\Users\Juan Ramirez\Documents\clients\acme-portal" href={here} counts={{ pending: 3, progress: 1, waiting: 1, review: 2, done: 8 }} />
            <ProjectCard name="Playground" color="green" path="Documents\playground" href={here} counts={{ progress: 2 }} />
          </div>
        </State>
        <State label="No tasks yet (it never had a task) and All done (every task is Done)">
          <div className="ds-gallery__cards">
            <ProjectCard name="Fresh start" color="cobalt" path="code\fresh-start" href={here} counts={{}} />
            <ProjectCard name="Shipped" color="amber" path="code\shipped" href={here} counts={{ done: 14 }} hadTasks />
          </div>
        </State>
        <State label="Loading (skeleton, busy, not a link)">
          <div className="ds-gallery__cards">
            <ProjectCard loading name="Loading" />
          </div>
        </State>
        <State label="Overflow: a long folder path is cut with an ellipsis and keeps the full path in the tooltip">
          <div className="ds-gallery__cards">
            <ProjectCard name="Globex billing" color="rose" path="…\acme-enterprise\services\billing\command-center-playground" fullPath={longPath} href={here} counts={{ waiting: 2, pending: 5 }} />
          </div>
        </State>
      </Section>

      <Section id="ds-banner" title="Banner">
        <State label="Neutral with one action (role status): archived project">
          <div className="ds-gallery__wide ds-gallery__wide--banner">
            <Banner title="This project is archived." action={<Button size="sm" icon="archive">Unarchive project</Button>}>Its tasks are read-only.</Banner>
          </div>
        </State>
        <State label="Warning with an action (role alert): folder missing">
          <div className="ds-gallery__wide ds-gallery__wide--banner">
            <Banner tone="warning" title="The folder is missing." action={<Button size="sm">Change folder</Button>}>Claude cannot start tasks until it is back.</Banner>
          </div>
        </State>
        <State label="Warning without an action: server unreachable">
          <div className="ds-gallery__wide ds-gallery__wide--banner">
            <Banner tone="warning" title="Cannot reach the server.">Changes are not saved until it is back.</Banner>
          </div>
        </State>
        <State label="Accent, closable (one-time notice): Close is a labelled icon button">
          <div className="ds-gallery__wide ds-gallery__wide--banner">
            <Banner tone="accent" icon="spark" title="Get notified when Claude needs you." action={<Button size="sm" href={here}>Open Settings</Button>} onClose={none} closeLabel="Close notice">Install the Claude Code hooks to know at once.</Banner>
          </div>
        </State>
        <State label="Narrow (320 px): the action wraps below the text">
          <div className="ds-gallery__wide ds-gallery__wide--narrow">
            <Banner tone="warning" title="The folder is missing." action={<Button size="sm">Change folder</Button>}>Claude cannot start tasks until it is back.</Banner>
          </div>
        </State>
      </Section>
    </>
  )
}
