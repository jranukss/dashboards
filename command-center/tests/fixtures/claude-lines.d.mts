/** Types for claude-lines.mjs, which stays plain JavaScript so the stub `claude` runs without flags. */

/** One line of a transcript, as written; readers parse the JSON themselves. */
export type TranscriptLine = Record<string, unknown> & { uuid?: string; sessionId?: string; type?: string }

export interface TranscriptWriter {
  user(text: string): TranscriptLine
  text(text: string): TranscriptLine
  toolUse(name: string, input: Record<string, unknown>): TranscriptLine
  toolResult(toolUse: TranscriptLine, content: string): TranscriptLine
}

export const FIXTURE_CWD: string
export const NEEDS_INPUT: string
export const REPLIES: Record<'ask' | 'needs-input' | 'finish', string>
export function projectDirName(cwd: string): string
export function requireTempFolder(dir: string | undefined, name?: string): void
export function findTranscript(home: string, id: string): string | undefined
export function lastEntry(file: string): TranscriptLine | undefined
export function appendLines(file: string, lines: TranscriptLine[]): void
export function transcriptWriter(options: { sessionId: string; cwd: string; entrypoint?: 'sdk-cli' | 'cli' | 'claude-desktop'; parentUuid?: string | null; now?: () => Date }): TranscriptWriter
export function workLines(w: TranscriptWriter, cwd: string): TranscriptLine[]
