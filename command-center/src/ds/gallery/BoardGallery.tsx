import { useState } from 'react'
import type { Status } from '../model'
import { EmptyState } from '../molecules/EmptyState'
import { TaskCard, type TaskCardProps } from '../molecules/TaskCard'
import { Board } from '../organisms/Board'
import { BoardColumn } from '../organisms/BoardColumn'
import { Section, State } from './parts'

const none = () => {}
const addLabel = 'Add task to Playground'
const cards = (...titles: string[]) => titles.map((title, i) => <TaskCard key={i} title={title} status="pending" onOpen={none} />)
const emptyBoard = <EmptyState compact headingLevel={4} title="No tasks in Playground yet" action="Add task" onAction={none} />

const tasks: Record<Status, TaskCardProps[]> = {
  pending: [
    { id: 'p1', title: 'Write the migration plan', priority: 'high', due: 'Oct 30' },
    { id: 'p2', title: 'Check the staging data', claude: true },
    { id: 'p3', title: 'Update the README' },
  ],
  progress: [{ id: 'g1', title: 'Fix the login redirect', claude: true, live: 'Editing auth.ts', action: 'open' }],
  waiting: [{ id: 'w1', title: 'Pick a payments provider', claude: true, live: 'Waiting for you', question: 'Stripe or Adyen?', action: 'respond' }],
  review: [{ id: 'r1', title: 'Review the billing PR', due: 'Oct 22', dueState: 'late', dueLate: '4 d late' }, { id: 'r2', title: 'Check the invoice layout' }],
  done: [{ id: 'd1', title: 'Set up the repository' }, { id: 'd2', title: 'Agree the scope' }],
}
const lane = (status: Status, extra: object = {}) => ({ status, tasks: tasks[status], ...extra })
const five = (extra: Partial<Record<Status, object>> = {}) => (['pending', 'progress', 'waiting', 'review', 'done'] as const).map((s) => lane(s, extra[s]))
const general = () => (['pending', 'progress', 'done'] as const).map((s) => lane(s))
const blank = () => (['pending', 'progress', 'waiting', 'review', 'done'] as const).map((status) => ({ status, tasks: [] as TaskCardProps[] }))

/** The T03.08 organisms: BoardColumn and Board, each in every state. */
export function BoardGallery() {
  const [log, setLog] = useState('nothing yet')
  const [older, setOlder] = useState(false)
  const onMove = (task: TaskCardProps, status: Status, index: number) => setLog(`onMove("${task.title}", ${status}, ${index})`)

  return (
    <>
      <Section id="ds-boardcolumn" title="BoardColumn">
        <State label="Default: a section named by status and count, the two-digit count, cards, and the dashed Add task row (a button named Add task to ‹project›)">
          <div className="ds-gallery__lane">
            <BoardColumn status="pending" addable onAdd={none} addLabel={addLabel}>{cards('Write the migration plan', 'Check the staging data')}</BoardColumn>
          </div>
        </State>
        <State label="Drop target: accent outline and tint (the app sets it while a card is over the lane)">
          <div className="ds-gallery__lane">
            <BoardColumn status="progress" dropTarget>{cards('Fix the login redirect')}</BoardColumn>
          </div>
        </State>
        <State label="Empty Pending lane on an empty board: the EmptyState replaces the lane's own Add task row (CR-011)">
          <div className="ds-gallery__lane">
            <BoardColumn status="pending" addable onAdd={none} addLabel={addLabel} empty={emptyBoard} />
          </div>
        </State>
        <State label="Empty lane with cards elsewhere: still shown, count 00, header only (never hidden)">
          <div className="ds-gallery__lane">
            <BoardColumn status="waiting" />
          </div>
        </State>
        <State label="Read-only (archived): no Add task, an empty lane says Nothing here">
          <div className="ds-gallery__lane">
            <BoardColumn status="done" readOnly />
          </div>
        </State>
        <State label="Done with older tasks: Show older (N) is a button with aria-expanded; the count is the last 7 days">
          <div className="ds-gallery__lane">
            <BoardColumn status="done" olderCount={6} olderOpen={older} onShowOlder={() => setOlder(!older)}>{cards('Set up the repository', 'Agree the scope')}</BoardColumn>
          </div>
        </State>
        <State label="Loading: two skeleton cards, busy">
          <div className="ds-gallery__lane">
            <BoardColumn status="review" loading />
          </div>
        </State>
      </Section>

      <Section id="ds-board" title="Board">
        <State label={`Default, five lanes (a project board). Each grip opens the Move menu (onMove). Last call: ${log}`}>
          <Board className="ds-gallery__board" columns={five()} onOpenTask={none} onTaskAction={none} onMove={onMove} onAdd={none} addLabel={addLabel} />
        </State>
        <State label="Move menu open on the first card: top and up disabled, then the other lanes">
          <Board
            className="ds-gallery__board ds-gallery__board--menu"
            columns={[lane('pending', { tasks: [{ ...tasks.pending[0], moveMenuOpen: true }, ...tasks.pending.slice(1)] }), lane('progress'), lane('done')]}
            onMove={onMove}
            onAdd={none}
            addLabel={addLabel}
          />
        </State>
        <State label="General tasks: three lanes, no Waiting for you or In review">
          <Board className="ds-gallery__board" columns={general()} onMove={onMove} onAdd={none} addLabel="Add task" />
        </State>
        <State label="Dragging: the source card is raised, the lane under it is the drop target (the app draws the placeholder)">
          <Board
            className="ds-gallery__board"
            columns={five({ pending: { tasks: [{ ...tasks.pending[0], dragging: true }, ...tasks.pending.slice(1)] }, review: { dropTarget: true } })}
            onAdd={none}
            addLabel={addLabel}
          />
        </State>
        <State label="Empty board: every lane 00, the EmptyState in Pending and no Add task row there">
          <Board className="ds-gallery__board" columns={blank()} onAdd={none} addLabel={addLabel} empty={emptyBoard} />
        </State>
        <State label="Read-only (archived project): no grips, no actions, no Add task, Nothing here in empty lanes">
          <Board className="ds-gallery__board" columns={five({ progress: { tasks: [] }, waiting: { tasks: [] } })} readOnly />
        </State>
        <State label="Loading: skeleton cards in every lane">
          <Board className="ds-gallery__board" columns={blank()} loading />
        </State>
        <State label="Overflow: five lanes in a narrow column scroll sideways inside the board; the page does not">
          <div className="ds-gallery__board-narrow">
            <Board columns={five()} onMove={onMove} />
          </div>
        </State>
      </Section>
    </>
  )
}
