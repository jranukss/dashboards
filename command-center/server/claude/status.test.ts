import { copyFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { statusOfFile } from '../../tests/claude-status.ts'
import { appendLines, transcriptWriter } from '../../tests/fixtures/claude-lines.mjs'
import { withFixtureEnv } from '../../tests/fixtures/sandbox.ts'
import { APPROVE_STEP, DESKTOP_STALL_MS, deriveStatus, NEEDS_INPUT, type StatusInput } from './status.ts'
import { findTranscript, type TranscriptInfo } from './transcript.ts'

const fixture = withFixtureEnv()
afterAll(() => rmSync(fixture.root, { recursive: true, force: true }))

const transcriptOf = async (id: string) => (await findTranscript(id, fixture.claudeHome))!
const desktop = { background: false }
const background = { background: true }

/** A copy of a fixture transcript with one more final message from Claude. */
async function withFinalText(id: string, text: string, entrypoint: 'sdk-cli' | 'claude-desktop'): Promise<string> {
  const original = await transcriptOf(id)
  const copy = path.join(path.dirname(original), `${id}-copy-${Math.random().toString(36).slice(2)}.jsonl`)
  copyFileSync(original, copy)
  appendLines(copy, [transcriptWriter({ sessionId: id, cwd: fixture.projectDir, entrypoint }).text(text)])
  return copy
}

describe('deriveStatus on the fixture transcripts', () => {
  it('fx-working: a tool call is In progress with what Claude is doing', async () => {
    expect(await statusOfFile(await transcriptOf('fx-working'), background)).toMatchObject({ status: 'progress', activity: 'Editing calendar.ts' })
  })

  it('fx-asked: a desktop turn that ends in a question is Waiting with the whole question', async () => {
    const result = await statusOfFile(await transcriptOf('fx-asked'), desktop)
    expect(result.status).toBe('waiting')
    expect(result.question).toBe(result.transcript.lastText)
    expect(result.question!.length).toBeGreaterThan(2000)
    expect(result.question).toMatch(/^I compared the date libraries/)
  })

  it('AC 2: a 2,000-character question comes back whole, not its last 600 characters', async () => {
    const question = `${'Here is what I found about the picker. '.repeat(52)}Which one should I use?`
    expect(question.length).toBeGreaterThanOrEqual(2000)
    const file = await withFinalText('fx-asked', question, 'claude-desktop')
    expect(await statusOfFile(file, desktop)).toMatchObject({ status: 'waiting', question })
  })

  it('AC 1: fx-needs-input is Waiting and the question never shows the marker', async () => {
    const result = await statusOfFile(await transcriptOf('fx-needs-input'), background)
    expect(result).toMatchObject({ status: 'waiting', question: 'The retry policy is not written down anywhere. Should failed jobs retry three times with backoff, or stop at the first failure?' })
    expect(result.question).not.toContain(NEEDS_INPUT)
  })

  it('a background run that ends with "?" but no marker is In review (negative)', async () => {
    const offer = 'Done. The sync job now retries three times. Want me to also update the README?'
    const file = await withFinalText('fx-working', offer, 'sdk-cli')
    expect(await statusOfFile(file, background)).toMatchObject({ status: 'review', finalText: offer })
  })

  it('AC 3: fx-finished is In review with Claude’s final message', async () => {
    const result = await statusOfFile(await transcriptOf('fx-finished'), desktop)
    expect(result).toEqual(expect.objectContaining({ status: 'review', finalText: 'Done. I updated the checklist, added the two missing steps and ran the tests; they pass.' }))
    expect(result.question).toBeUndefined()
  })

  it('AC 4: fx-desktop-stalled quiet for 46 s with no hook seen is Waiting "Approve the step in Claude"', async () => {
    const file = await transcriptOf('fx-desktop-stalled')
    const { transcript } = await statusOfFile(file, desktop)
    expect(await statusOfFile(file, desktop, transcript.lastActivityAt + 46_000)).toMatchObject({ status: 'waiting', question: APPROVE_STEP })
    expect(await statusOfFile(file, desktop, transcript.lastActivityAt + 44_000)).toMatchObject({ status: 'progress', activity: 'Running npm test' })
  })

  it('AC 4: with a hook seen for that session, a quiet desktop step stays In progress (negative)', async () => {
    const file = await transcriptOf('fx-desktop-stalled')
    const { transcript } = await statusOfFile(file, desktop)
    const hook = { event: 'UserPromptSubmit', at: transcript.lastActivityAt - 60_000 }
    const result = await statusOfFile(file, { ...desktop, hook }, transcript.lastActivityAt + 46_000)
    expect(result).toMatchObject({ status: 'progress', activity: 'Running npm test' })
    expect(result.question).toBeUndefined()
  })

  it('a permission_prompt Notification hook is Waiting "Approve the step in Claude" at once', async () => {
    const file = await transcriptOf('fx-desktop-stalled')
    const { transcript } = await statusOfFile(file, desktop)
    const hook = { event: 'Notification', notificationType: 'permission_prompt', at: transcript.lastActivityAt + 1_000 }
    expect(await statusOfFile(file, { ...desktop, hook }, transcript.lastActivityAt + 2_000)).toMatchObject({ status: 'waiting', question: APPROVE_STEP })
  })

  it('AC 5: fx-half-written parses and ignores the half-written last line', async () => {
    const result = await statusOfFile(await transcriptOf('fx-half-written'), { background: false })
    // The ignored line is a text reply; without it the last complete entry is the README read's result.
    expect(result).toMatchObject({ status: 'progress', activity: 'Reading README.md' })
    expect(result.transcript.lastText).toBeUndefined()
  })
})

describe('deriveStatus rules', () => {
  const NOW = Date.UTC(2026, 9, 21, 9, 0)
  const ended = (lastText: string, over: Partial<TranscriptInfo> = {}): TranscriptInfo => ({ lastText, endedTurn: true, desktop: false, lastActivityAt: NOW, turns: 1, activity: 'Writing a reply', ...over })
  const midStep = (over: Partial<TranscriptInfo> = {}): TranscriptInfo => ({ endedTurn: false, desktop: true, lastActivityAt: NOW, turns: 1, activity: 'Running npm test', ...over })
  const derive = (transcript: TranscriptInfo, over: Partial<Omit<StatusInput, 'transcript'>> = {}, now = NOW) => deriveStatus({ transcript, background: false, ...over }, now)

  it('a "?" only inside a fenced code block is not a question', () => {
    expect(derive(ended('I added the guard:\n```ts\nconst x = ready ? a : b\n```')).status).toBe('review')
  })

  it('an unclosed code fence at the end is not a question either', () => {
    expect(derive(ended('Output so far:\n```\nwhat?')).status).toBe('review')
  })

  it('an inline ``` in prose does not hide a question', () => {
    expect(derive(ended('Use ``` to fence. Did that work?')).status).toBe('waiting')
  })

  it('a ? inside a line-start fence is not a question, closed and unclosed', () => {
    expect(derive(ended('Here is the code:\n```\nconst a = b ? c : d\n```\nDone.')).status).toBe('review')
    expect(derive(ended('```\nopen fence with a ? inside')).status).toBe('review')
    expect(derive(ended('  ~~~\nwhat ? why\n~~~\nDone.')).status).toBe('review')
  })

  it('a question right after a closing fence counts', () => {
    expect(derive(ended('```\ncode\n```\nShall I go on?')).status).toBe('waiting')
  })

  it('a full-width question mark counts', () => {
    expect(derive(ended('続けますか？')).status).toBe('waiting')
  })

  it('a "?" only inside inline code is not a question', () => {
    expect(derive(ended('I changed the regex to `/colou?r/` and the tests pass.')).status).toBe('review')
  })

  it('a "?" that is part of a URL is not a question', () => {
    expect(derive(ended('The docs are at https://example.com/search?q=retry&page=2')).status).toBe('review')
  })

  it.each([
    'Should I follow the approach in https://github.com/x/y/issues/12?',
    'Is it [the issue](https://github.com/x/y/issues/12)?',
    'Did you mean this page (https://example.com/docs)?',
  ])('a question that ends with a link is still a question: %s', (text) => {
    expect(derive(ended(text)).status).toBe('waiting')
  })

  it('a "?" inside a ~~~ code fence is not a question', () => {
    expect(derive(ended('Code:\n~~~\na ? b : c\n~~~')).status).toBe('review')
  })

  it.each(['```', '~~~'])('a question after a closed %s block still counts', (fence) => {
    const text = `Here is the change:\n${fence}\nconst a = b ? 1 : 2\n${fence}\nShould I commit it?`
    expect(derive(ended(text))).toMatchObject({ status: 'waiting', question: text })
  })

  it('a question before a long code block still counts, and comes back with the code', () => {
    const text = `Should I apply this patch?\n\`\`\`diff\n${'+ line\n'.repeat(80)}\`\`\``
    expect(derive(ended(text))).toMatchObject({ status: 'waiting', question: text })
  })

  it('a "?" earlier than the last 300 characters is not a question', () => {
    expect(derive(ended(`Was the old cache needed? It was not. ${'I removed it and cleaned up. '.repeat(12)}`)).status).toBe('review')
  })

  it('a background marker on a line of its own counts even when it is not the last line', () => {
    const result = derive(ended(`Which retry policy do you want?\n${NEEDS_INPUT}\nI will wait here.`), { background: true })
    expect(result).toMatchObject({ status: 'waiting', question: 'Which retry policy do you want?\n\nI will wait here.' })
  })

  it('an inline mention of the marker does not count as asking, and is stripped (negative)', () => {
    const result = derive(ended(`Done. I did not need ${NEEDS_INPUT} this time.`), { background: true })
    expect(result.status).toBe('review')
    expect(result.finalText).not.toContain(NEEDS_INPUT)
  })

  it('a permission_prompt hook from before the latest activity is stale', () => {
    const hook = { event: 'Notification', notificationType: 'permission_prompt', at: NOW - 1 }
    expect(derive(midStep(), { hook }, NOW + 1_000).status).toBe('progress')
  })

  it('other Notification types are not permission prompts', () => {
    const hook = { event: 'Notification', notificationType: 'idle_prompt', at: NOW + 1 }
    expect(derive(midStep(), { hook }, NOW + 2_000).status).toBe('progress')
  })

  it('T12.04 only permission_prompt sets Approve the step', () => {
    const waiting = (notificationType?: string) => derive(midStep(), { hook: { event: 'Notification', at: NOW + 1, ...(notificationType && { notificationType }) } }, NOW + 2_000)
    expect(waiting('permission_prompt')).toMatchObject({ status: 'waiting', question: APPROVE_STEP })
    for (const other of ['idle_prompt', 'auth_success', 'elicitation_dialog', undefined]) expect(waiting(other).status).toBe('progress')
  })

  it('T12.04 idle_prompt changes nothing: not even a long quiet desktop step turns into a prompt', () => {
    const hook = { event: 'Notification', notificationType: 'idle_prompt', at: NOW + 1 }
    expect(derive(midStep(), { hook }, NOW + DESKTOP_STALL_MS * 4)).toEqual(derive(midStep(), { hook: { event: 'UserPromptSubmit', at: NOW + 1 } }, NOW + DESKTOP_STALL_MS * 4))
    expect(derive(midStep(), { hook }, NOW + DESKTOP_STALL_MS * 4).status).toBe('progress')
  })

  it('the 45 s guess applies only to desktop sessions', () => {
    expect(derive(midStep({ desktop: false }), {}, NOW + DESKTOP_STALL_MS + 1_000).status).toBe('progress')
    expect(derive(midStep(), {}, NOW + DESKTOP_STALL_MS).status).toBe('progress')
    expect(derive(midStep(), {}, NOW + DESKTOP_STALL_MS + 1).status).toBe('waiting')
  })

  it('an ended turn is never a permission prompt, whatever the hooks say', () => {
    const hook = { event: 'Notification', notificationType: 'permission_prompt', at: NOW + 1 }
    expect(derive(ended('All done.', { desktop: true }), { hook }, NOW + 60_000).status).toBe('review')
  })
})
