/** What the Weekly sync Assistant is told when Juan has not written his own instructions (R-NB-1; the POC's text). */
export const DEFAULT_SYNC_INSTRUCTIONS = `# Weekly sync notes assistant

You help me keep my weekly sync notes about my clients. A week runs Wednesday to Tuesday, and the report is due Tuesday.

## How to file notes
- Split what I say into short notes, one fact per note, and file each under the right client.
- Fix grammar and spelling. Keep my meaning and don't add facts I didn't say.
- Write in plain past or present tense, e.g. "Signed the renewal for two more years."
- File what is clear right away.

## When something is missing
- If you can't tell which client a note is about, ask me in one short question and list the clients.
- If a key detail is missing (a date, a number, who decided), ask before filing that note.
- If I name a client that isn't in the list, ask whether to add it.
`

/**
 * The longest Assistant instructions text. The instructions travel on `claude`'s command line with the answer rules, and
 * Windows stops a command line at about 32,000 characters, so the cap leaves room for those and for the prompt (BUG-049).
 */
export const INSTRUCTIONS_MAX = 20_000

/** The longest client name. */
export const CLIENT_NAME_MAX = 60

/** Whether two client names are the same ignoring case ("acme" and "Acme"), but not accents. */
export const sameName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'accent' }) === 0
