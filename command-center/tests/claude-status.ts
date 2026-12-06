import { deriveStatus, type DerivedStatus, type StatusInput } from '../server/claude/status.ts'
import { readTranscriptTail, type TranscriptInfo } from '../server/claude/transcript.ts'

/**
 * Reads a transcript file and derives its status, the way the follower will (T07.01). Unit tests and
 * QA run it on copies of the fixture transcripts.
 */
export async function statusOfFile(file: string, options: Omit<StatusInput, 'transcript'>): Promise<DerivedStatus & { transcript: TranscriptInfo }> {
  const transcript = await readTranscriptTail(file)
  return { ...deriveStatus({ ...options, transcript }), transcript }
}
