import { useState } from 'react'
import { Button } from '../atoms/Button'
import { CommandTrigger } from '../molecules/CommandTrigger'
import { DueRow } from '../molecules/DueRow'
import { EmptyState } from '../molecules/EmptyState'
import { MeetingRow } from '../molecules/MeetingRow'
import { StatTile } from '../molecules/StatTile'
import { StatusBar } from '../molecules/StatusBar'
import { STATUSES } from '../model'
import { Section, State } from './parts'

const none = () => {}
const title120 = "Quarterly planning workshop for the customer portal single sign-on and billing rewrite with the whole platform team (Q4)"
const example = 'Tell Claude what to do: “add a task to Dashboards: hook up calendar, due Friday”'

/** The display molecules of T03.05: counts, bars, meetings, due rows, empty areas and the command trigger. */
export function DisplayMoleculesGallery() {
  const [opened, setOpened] = useState('nothing yet')
  const [pulseKey, setPulseKey] = useState(0)

  return (
    <>
      <Section id="ds-stattile" title="StatTile">
        <State label="Default, one tile per status in status order (the Done tile is labelled Done · 7 days and read as Done in the last 7 days, 4)">
          <div className="ds-gallery__tiles">
            {STATUSES.map((s, i) =>
              s === 'done' ? (
                <StatTile key={s} status={s} count={4} label="Done · 7 days" srLabel="Done in the last 7 days" />
              ) : (
                <StatTile key={s} status={s} count={i + 1} />
              ),
            )}
          </div>
        </State>
        <State label="Zero (dimmed value, faded rail) and 100 or more (shown in full)">
          <div className="ds-gallery__tiles">
            <StatTile status="waiting" count={0} />
            <StatTile status="review" count={0} />
            <StatTile status="progress" count={128} />
          </div>
        </State>
        <State label="Waiting above zero (live dot; pulses 3 times only on a change while the page is open, never under reduced motion)">
          <div className="ds-gallery__tiles" data-testid="ds-stattile-pulse">
            <StatTile key={pulseKey} status="waiting" count={1} pulse={pulseKey > 0} />
            <Button size="sm" onClick={() => setPulseKey(pulseKey + 1)}>Replay Waiting pulse</Button>
          </div>
        </State>
        <State label="Loading (skeleton, never 00; busy)">
          <div className="ds-gallery__tiles">
            <StatTile status="waiting" count={0} loading />
            <StatTile status="done" count={0} label="Done · 7 days" loading />
          </div>
        </State>
        <State label="Read as: Done in the last 7 days, 2 (the leading zero is not read)">
          <div className="ds-gallery__tiles">
            <StatTile status="done" count={2} label="Done · 7 days" srLabel="Done in the last 7 days" />
          </div>
        </State>
      </Section>

      <Section id="ds-statusbar" title="StatusBar">
        <State label="Default (md): 1 in progress, 4 in review is 20% and 80%">
          <div className="ds-gallery__bar-wrap"><StatusBar counts={{ progress: 1, review: 4 }} /></div>
        </State>
        <State label="Large, all five statuses in status order (Done is the last 7 days)">
          <div className="ds-gallery__bar-wrap"><StatusBar size="lg" counts={{ pending: 3, progress: 2, waiting: 1, review: 4, done: 6 }} /></div>
        </State>
        <State label="Empty: no segments, labelled No tasks (never an empty coloured bar)">
          <div className="ds-gallery__bar-wrap"><StatusBar counts={{}} /></div>
          <div className="ds-gallery__bar-wrap"><StatusBar size="lg" counts={{ pending: 0, done: 0 }} /></div>
        </State>
        <State label="One status fills the bar, and a custom label">
          <div className="ds-gallery__bar-wrap"><StatusBar counts={{ pending: 7 }} /></div>
          <div className="ds-gallery__bar-wrap"><StatusBar counts={{ progress: 2, done: 1 }} label="3 tasks, 1 done this week" /></div>
        </State>
      </Section>

      <Section id="ds-meetingrow" title="MeetingRow">
        <State label="Row: time, title, meta and Join (named Join and the title; opens a new tab)">
          <div className="ds-gallery__meetings">
            <MeetingRow time="14:30" title="Acme weekly sync" meta="30 min · 4 people · Google Meet" joinUrl="https://meet.example.com/acme" />
            <MeetingRow time="16:00" title="Design review" meta="1 h · Room 2" joinUrl="https://meet.example.com/design" />
          </div>
        </State>
        <State label="Callout (next): countdown, time range and Join; the focus ring inside uses on-claude">
          <div className="ds-gallery__meetings">
            <MeetingRow next time="14:30" end="15:00" startsIn="in 25 min" title="Acme weekly sync" meta="30 min · 4 people · Google Meet" joinUrl="https://meet.example.com/acme" />
          </div>
        </State>
        <State label="Now (Q-026): the meeting has started, the countdown reads Now">
          <div className="ds-gallery__meetings">
            <MeetingRow next now time="14:30" end="15:00" startsIn="Now" title="Acme weekly sync" meta="30 min · 4 people · Google Meet" joinUrl="https://meet.example.com/acme" />
          </div>
        </State>
        <State label="No join link: no button, the place shows in meta">
          <div className="ds-gallery__meetings">
            <MeetingRow time="11:00" title="Lunch with Dana" meta="1 h · Cafe Roma" />
            <MeetingRow next time="11:00" end="12:00" startsIn="in 2 h" title="Lunch with Dana" meta="1 h · Cafe Roma" />
          </div>
        </State>
        <State label="Overflow: a long title is cut in a row and wraps in the callout">
          <div className="ds-gallery__meetings">
            <MeetingRow time="09:15" title="Quarterly planning workshop for the customer portal single sign-on and billing rewrite with the whole platform team" meta="1 h 30 min · 12 people" joinUrl="https://meet.example.com/plan" />
            <MeetingRow next time="09:15" end="10:45" startsIn="in 40 min" title="Quarterly planning workshop for the customer portal single sign-on and billing rewrite with the whole platform team" meta="1 h 30 min · 12 people" joinUrl="https://meet.example.com/plan" />
          </div>
        </State>
        <State label="TR-006 long title: a plain row shows 2 lines then an ellipsis; the callout shows the title in full">
          <div className="ds-gallery__meetings">
            <MeetingRow time="09:15" title={title120} meta="1 h · 12 people" joinUrl="https://meet.example.com/plan" />
            <MeetingRow next time="09:15" end="10:15" startsIn="in 40 min" title={title120} meta="1 h · 12 people" joinUrl="https://meet.example.com/plan" />
          </div>
        </State>
      </Section>

      <Section id="ds-duerow" title="DueRow">
        <State label={`Default, hover and focus (point at or Tab to them); each row is one button named from what is seen, then the date in words · opened: ${opened}`}>
          <div className="ds-gallery__rows">
            <DueRow day="24" month="Oct · Sat" title="Send the Acme proposal" project={{ name: 'Acme portal', color: 'teal' }} status="progress" relative="in 3 d" fullDate="Sat, Oct 24" onClick={() => setOpened('Send the Acme proposal')} />
            <DueRow day="22" month="Oct · Thu" title="Review the billing PR" project={{ name: 'Globex billing', color: 'rose' }} status="review" relative="tomorrow" fullDate="Thu, Oct 22" onClick={() => setOpened('Review the billing PR')} />
          </div>
        </State>
        <State label="Late: the distance is red with an alert icon and the word late is visible, never colour alone">
          <div className="ds-gallery__rows">
            <DueRow day="19" month="Oct · Mon" title="Fix the login redirect" project={{ name: 'Acme portal', color: 'teal' }} status="waiting" relative="2 d late" late fullDate="Mon, Oct 19" onClick={none} />
          </div>
        </State>
        <State label="No date: the block says No date; a task with no project is a General task">
          <div className="ds-gallery__rows">
            <DueRow title="Tidy the downloads folder" status="pending" onClick={none} />
            <DueRow day="23" month="Oct · Fri" title="Call the accountant" status="pending" relative="in 2 d" fullDate="Fri, Oct 23" onClick={none} />
          </div>
        </State>
        <State label="Overflow: the title is cut with an ellipsis; the full title is in the name">
          <div className="ds-gallery__rows ds-gallery__rows--narrow">
            <DueRow day="30" month="Oct · Fri" title="Write the migration plan for moving every customer account to the new single sign-on provider" project={{ name: 'Acme customer portal and billing', color: 'violet' }} status="progress" relative="in 9 d" fullDate="Fri, Oct 30" onClick={none} />
          </div>
        </State>
        <State label="TR-006 long date text: the date block never wraps, it is at least 56 px wide and grows with its text">
          <div className="ds-gallery__rows ds-gallery__rows--narrow">
            <DueRow day="30" month="Wednesday · Sept" title="Call the accountant" status="pending" relative="in 9 d" fullDate="Wednesday, September 30" onClick={none} />
            <DueRow day="3" month="Oct · Sat" title="Call the accountant" status="pending" relative="in 9 d" fullDate="Sat, Oct 3" onClick={none} />
          </div>
        </State>
      </Section>

      <Section id="ds-emptystate" title="EmptyState">
        <State label="With an action (a real button)">
          <div className="ds-gallery__empty">
            <EmptyState title="No general tasks yet" action="Add task" onAction={none} headingLevel={3}>Things that don't belong to a project.</EmptyState>
          </div>
          <div className="ds-gallery__empty">
            <EmptyState title="This folder has no CLAUDE.md yet" icon="book" action="Create CLAUDE.md" actionIcon="pen" actionVariant="secondary" onAction={none}>
              Add one to tell Claude what the project is, how to work in it, and what to avoid. It starts from a short template.
            </EmptyState>
          </div>
        </State>
        <State label="Without an action (archived, read-only)">
          <div className="ds-gallery__empty">
            <EmptyState title="This folder has no CLAUDE.md yet" icon="book">Archived projects are read-only.</EmptyState>
          </div>
        </State>
        <State label="Compact, inside a lane (title only)">
          <div className="ds-gallery__lane">
            <EmptyState compact headingLevel={4} title="No tasks in Acme portal yet" action="Add task" onAction={none} />
          </div>
        </State>
      </Section>

      <Section id="ds-commandtrigger" title="CommandTrigger">
        <State label="Default, hover and focus (point at or Tab to it); named by the placeholder then the key">
          <div className="ds-gallery__wide">
            <CommandTrigger placeholder={example} onClick={none} />
          </div>
        </State>
        <State label="Disabled with its reason (linked with aria-describedby)">
          <div className="ds-gallery__wide">
            <CommandTrigger placeholder={example} disabled disabledReason="Claude CLI not found" />
          </div>
        </State>
        <State label="Overflow: the placeholder is cut with an ellipsis on a narrow width">
          <div className="ds-gallery__wide ds-gallery__wide--narrow">
            <CommandTrigger placeholder={example} onClick={none} />
          </div>
        </State>
      </Section>
    </>
  )
}
