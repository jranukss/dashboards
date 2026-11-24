import { describe, expect, it, vi } from 'vitest'
import { QUESTION_ID, hasTimer, initialQueue, questionCount, questionText, reduce, shown, undoOf } from './queue.ts'
import type { QueueAction, QueueState, ToastSpec } from './queue.ts'

const run = (actions: QueueAction[], from: QueueState = initialQueue) => actions.reduce(reduce, from)
const show = (spec: Partial<ToastSpec> & { text: string }): QueueAction => ({ type: 'show', spec: { tone: 'success', ...spec } })
const undo = (text = 'Deleted Fix login copy'): QueueAction => show({ text, action: { label: 'Undo', run: () => undefined } })
const ask = (count: number, respond = () => undefined) => questionCount({ count, project: 'Dashboards', respond })

describe('T04.02 toast queue (Toast.md acceptance criteria)', () => {
  it('AC 1: an Undo toast has no timer and stays until closed or replaced, however long', () => {
    const state = run([undo()])
    expect(shown(state)?.text).toBe('Deleted Fix login copy')
    expect(hasTimer(shown(state)!)).toBe(false)
    expect(undoOf(state)).toBe(shown(state))
    expect(shown(run([{ type: 'close' }], state))).toBeNull()
    expect(shown(run([show({ text: 'Copied path' })], state))?.text).toBe('Copied path')
  })

  it('AC 1: the Undo action runs once and closes the toast', () => {
    const state = run([undo()])
    const closed = run([{ type: 'action', id: shown(state)!.id }], state)
    expect(shown(closed)).toBeNull()
    expect(undoOf(closed)).toBeNull()
  })

  it('AC 2: Ctrl+Z has an Undo to run only while an Undo toast shows', () => {
    expect(undoOf(initialQueue)).toBeNull()
    expect(undoOf(run([show({ text: 'Saved CLAUDE.md' })]))).toBeNull()
    expect(undoOf(run([show({ text: 'Task added', action: { label: 'View', run: () => undefined } })]))).toBeNull()
    expect(undoOf(run([undo()]))?.action?.label).toBe('Undo')
  })

  it('AC 3: the queue does not react to typing, so the Undo toast stays (the text-field check is in ToastRegion.test)', () => {
    const state = run([undo()])
    expect(undoOf(state)).not.toBeNull()
    expect(run([], state)).toBe(state)
  })

  it('AC 4: a toast without an action has a 5 s timer, one with an action or marked persistent has none', () => {
    expect(hasTimer(shown(run([show({ text: 'Copied path' })]))!)).toBe(true)
    expect(hasTimer(shown(run([show({ text: 'Task added', action: { label: 'View', run: () => undefined } })]))!)).toBe(false)
    expect(hasTimer(shown(run([show({ text: 'Stay', persistent: true })]))!)).toBe(false)
  })

  it('AC 5: a short toast makes the question toast step aside, and it comes back with the current count', () => {
    let state = run([ask(1)])
    expect(shown(state)).toMatchObject({ id: QUESTION_ID, tone: 'warning', text: 'Claude needs an answer in Dashboards', question: true })
    state = run([undo()], state)
    expect(shown(state)?.text).toBe('Deleted Fix login copy')
    state = run([ask(2), { type: 'close', id: shown(state)!.id }], state)
    expect(shown(state)?.text).toBe('Claude needs answers in 2 tasks')
  })

  it('AC 6: a question arriving while an Undo toast shows waits; the Undo is not replaced (Q-050)', () => {
    let state = run([undo(), ask(1)])
    expect(shown(state)?.text).toBe('Deleted Fix login copy')
    expect(undoOf(state)).not.toBeNull()
    state = run([{ type: 'close' }], state)
    expect(shown(state)?.text).toBe('Claude needs an answer in Dashboards')
  })

  it('AC 6: a question waits behind a short toast too', () => {
    const state = run([show({ text: 'Copied path' }), ask(1)])
    expect(shown(state)?.text).toBe('Copied path')
  })

  it('AC 7: three questions merge into one toast; after two are answered it names the project', () => {
    const state = run([ask(3)])
    expect(shown(state)?.text).toBe('Claude needs answers in 3 tasks')
    expect(shown(run([ask(1)], state))?.text).toBe('Claude needs an answer in Dashboards')
    expect(questionText({ count: 1, respond: () => undefined })).toBe('Claude needs an answer')
  })

  it('T16.23 the question text names a project session, a general title, and says places when a session is among several', () => {
    const respond = () => undefined
    expect(questionText({ count: 1, project: 'Playground', session: 'Tidy the footer', respond })).toBe('Claude needs an answer in Playground · Tidy the footer')
    expect(questionText({ count: 1, title: 'Plan the week', respond })).toBe('Claude needs an answer in “Plan the week”')
    expect(questionText({ count: 2, places: true, respond })).toBe('Claude needs answers in 2 places')
    expect(questionText({ count: 2, respond })).toBe('Claude needs answers in 2 tasks')
  })

  it('AC 7: Respond is the question toast action and runs what the caller gave', () => {
    const respond = vi.fn()
    shown(run([ask(3, respond)]))!.action!.run()
    expect(respond).toHaveBeenCalledOnce()
  })

  it('AC 8: once the Undo toast is closed or replaced there is nothing to undo', () => {
    const state = run([undo('Deleted Playground')])
    expect(undoOf(run([{ type: 'close' }], state))).toBeNull()
    expect(undoOf(run([show({ text: 'Archived Old Site' })], state))).toBeNull()
  })

  it('a question toast Juan closed stays away until a new question arrives, and 0 clears it', () => {
    let state = run([ask(2), { type: 'close' }])
    expect(shown(state)).toBeNull()
    expect(shown(run([ask(1)], state))).toBeNull()
    expect(shown(run([ask(2)], state))).toBeNull()
    expect(shown(run([ask(3)], state))?.text).toBe('Claude needs answers in 3 tasks')
    state = run([ask(0), ask(1)], state)
    expect(shown(state)?.text).toBe('Claude needs an answer in Dashboards')
    expect(shown(run([ask(0)], state))).toBeNull()
  })

  it('using the question action closes it; closing a replaced toast by its old id changes nothing', () => {
    const state = run([ask(1)])
    expect(shown(run([{ type: 'action', id: QUESTION_ID }], state))).toBeNull()
    const first = shown(run([show({ text: 'one' })]))!
    const second = run([show({ text: 'one' }), show({ text: 'two' })])
    expect(run([{ type: 'close', id: first.id }], second)).toBe(second)
  })

  it('T07.10 AC 1: one question toast per askedAt; the same askedAt again changes nothing, a new one reopens a closed toast', () => {
    const asked = (askedAt: number, count = 1) => questionCount({ count, project: 'Dashboards', respond: () => undefined, askedAt })
    const first = run([asked(100)])
    expect(shown(first)?.text).toBe('Claude needs an answer in Dashboards')
    expect(shown(run([asked(100)], first))?.text).toBe('Claude needs an answer in Dashboards')
    const closed = run([{ type: 'close' }], first)
    expect(shown(run([asked(100)], closed))).toBeNull()
    expect(shown(run([asked(200)], closed))?.text).toBe('Claude needs an answer in Dashboards')
  })

  it('T07.10 AC 2: a second question while the first is unanswered is one toast with the count', () => {
    const state = run([questionCount({ count: 1, project: 'Dashboards', respond: () => undefined, askedAt: 100 }), questionCount({ count: 2, respond: () => undefined, askedAt: 200 })])
    expect(shown(state)?.text).toBe('Claude needs answers in 2 tasks')
  })

  it('T07.10 a count update without askedAt keeps the last askedAt', () => {
    const closed = run([questionCount({ count: 2, respond: () => undefined, askedAt: 100 }), { type: 'close' }])
    expect(closed.lastAskedAt).toBe(100)
    expect(shown(run([ask(1)], closed))).toBeNull()
  })
})
