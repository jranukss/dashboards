import { describe, expect, test } from 'vitest'
import type { ChatPrompt } from '../../../shared/chat.ts'
import { cardBody, cardHeading, cardKind, questionsOf } from './promptText.ts'

const prompt = (over: Partial<ChatPrompt> = {}): ChatPrompt => ({ promptId: 'p1', kind: 'permission', toolName: 'Bash', summary: 'npm test', input: { command: 'npm test' }, suggestions: [], allowAlways: false, line: 'Run `npm test`?', at: 1, ...over })

describe('T16.03 what a card says', () => {
  test('headings follow the tool (C-PERM-1 to C-PERM-4, C-PLAN-1, C-Q-0)', () => {
    expect(cardHeading(prompt())).toBe('Claude wants to run a command')
    expect(cardHeading(prompt({ toolName: 'Edit', line: 'Edit calc.py?' }))).toBe('Claude wants to edit a file')
    expect(cardHeading(prompt({ toolName: 'Write', line: 'Create notes.md?' }))).toBe('Claude wants to create a file')
    expect(cardHeading(prompt({ toolName: 'Write', line: 'Edit notes.md?' }))).toBe('Claude wants to edit a file')
    expect(cardHeading(prompt({ toolName: 'WebFetch' }))).toBe('Claude wants to open a web page')
    expect(cardHeading(prompt({ toolName: 'WebSearch' }))).toBe('Claude wants to search the web')
    expect(cardHeading(prompt({ toolName: 'mcp__notes__add' }))).toBe('Claude wants to use mcp__notes__add')
    expect(cardHeading(prompt({ kind: 'plan', toolName: 'ExitPlanMode' }))).toBe('Claude has a plan')
    const one = { questions: [{ question: 'Which?', options: [{ label: 'A' }] }] }
    expect(cardHeading(prompt({ kind: 'question', input: one }))).toBe('Claude has a question')
    expect(cardHeading(prompt({ kind: 'question', input: { questions: [...one.questions, ...one.questions] } }))).toBe('Claude has 2 questions')
  })

  test('the card kind picks the icon', () => {
    expect([prompt(), prompt({ toolName: 'Write' }), prompt({ toolName: 'Grep' }), prompt({ toolName: 'WebFetch' }), prompt({ toolName: 'Skill' }), prompt({ kind: 'plan' })].map(cardKind)).toEqual(['command', 'edit', 'read', 'web', 'other', 'plan'])
  })

  test('the body: a command in a scroll box, an edit as a diff, a file as a path, an address as text', () => {
    expect(cardBody(prompt())).toEqual({ code: 'npm test' })
    expect(cardBody(prompt({ toolName: 'Write', summary: 'src/new.ts' }))).toEqual({ path: 'src/new.ts' })
    expect(cardBody(prompt({ toolName: 'WebFetch', summary: 'https://example.com/a?b=c' }))).toEqual({ text: 'https://example.com/a?b=c' })
    expect(cardBody(prompt({ toolName: 'Edit', summary: 'calc.py\n--- old\nx = 1\ny = 2\n+++ new\nx = 3' }))).toEqual({
      diff: { file: 'calc.py', removed: 2, added: 1, lines: [{ t: 'del', text: 'x = 1' }, { t: 'del', text: 'y = 2' }, { t: 'add', text: 'x = 3' }] },
    })
    expect(cardBody(prompt({ description: 'Needs the network', decisionReason: 'ignored' }))).toEqual({ summary: 'Needs the network', code: 'npm test' })
    expect(cardBody(prompt({ decisionReason: 'Outside the folder' }))).toMatchObject({ summary: 'Outside the folder' })
  })

  test('an edit that is only new text has no removed lines, and one the card cannot parse falls back to the text (negative)', () => {
    expect(cardBody(prompt({ toolName: 'Edit', summary: 'a.txt\n--- old\n\n+++ new\nhello' })).diff).toMatchObject({ removed: 0, added: 1 })
    expect(cardBody(prompt({ toolName: 'Edit', summary: 'just text' }))).toEqual({ code: 'just text' })
  })

  test('a plan and a question have no body of their own here (the plan is drawn as markdown by the card)', () => {
    expect(cardBody(prompt({ kind: 'plan', summary: '1. Do it' }))).toEqual({})
    expect(cardBody(prompt({ kind: 'question', summary: 'Which?' }))).toEqual({})
  })

  test('questions: ids by position, one answer unless multi-select, unreadable entries dropped (negative)', () => {
    const input = {
      questions: [
        { question: 'Which layout?', header: 'Layout', multiSelect: false, options: [{ label: 'Keep it', description: 'Keep the current layout' }, { label: 'Split' }, { description: 'no label' }] },
        { question: 'Which checks?', multiSelect: true, options: [{ label: 'Lint' }] },
        { header: 'no question' },
        null,
      ],
    }
    expect(questionsOf(prompt({ kind: 'question', input }))).toEqual([
      { id: '0', header: 'Layout', question: 'Which layout?', multi: false, options: [{ label: 'Keep it', description: 'Keep the current layout' }, { label: 'Split' }] },
      { id: '1', question: 'Which checks?', multi: true, options: [{ label: 'Lint' }] },
    ])
    expect(questionsOf(prompt({ kind: 'question', input: {} }))).toEqual([])
  })
})
