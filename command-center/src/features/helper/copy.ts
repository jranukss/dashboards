/** The words of the stop and restart confirms and their toast (product/v2/copy.md C-HLP-6 to C-HLP-9, C-HLP-16, C-HLP-19). */

const sessions = (n: number) => (n === 1 ? '1 Claude session' : `${n} Claude sessions`)

/** C-HLP-7's extra line, for when requests wait for an answer: `waiting` is how many of the sessions wait on Juan. */
const requestsLine = (waiting: number): string =>
  `${waiting === 1 ? '1 request waiting for your answer is cancelled' : `${waiting} requests waiting for your answer are cancelled`}; Claude asks again when it continues.`

/** C-HLP-7: what stopping does, with the extra line when requests wait for an answer. */
export function stopsLine(active: number, waiting: number): string {
  const base = `${sessions(active)} ${active === 1 ? 'stops' : 'stop'} now. Their conversations are kept, and each one continues when you send it a message.`
  return waiting <= 0 ? base : `${base} ${requestsLine(waiting)}`
}

/** C-HLP-18: the body of the Quit and stop Claude confirm. With nothing running (the count fell while it was open) it says so, as the always-ask alternative of flows/background-helper.md section 4a. */
export function quitStopsLine(active: number, waiting: number): string {
  if (active <= 0) return 'No Claude sessions are working. Command Center quits and stops the background helper.'
  const base =
    active === 1
      ? '1 Claude session stops now, then Command Center quits. Its conversation is kept, and it continues when you send it a message.'
      : `${active} Claude sessions stop now, then Command Center quits. Their conversations are kept, and each one continues when you send it a message.`
  return waiting <= 0 ? base : `${base} ${requestsLine(waiting)}`
}

/** C-HLP-29: a Claude process would not stop, so the app stayed open. */
export const QUIT_STOP_FAILED = "Couldn't stop everything. Try again."

/** C-HLP-9: the toast once the new helper runs. */
export const restartedLine = (stopped: number): string => (stopped > 0 ? `Background helper restarted. ${sessions(stopped)} ${stopped === 1 ? 'was' : 'were'} stopped.` : 'Background helper restarted.')

/** C-HLP-16: the update banner's text; with nothing running on the old helper there is nothing more to say than the first part. */
export function updateLine(active: number): string {
  const first = 'Command Center was updated. Restart the background helper to finish'
  return active > 0 ? `${first}; Claude is still working in ${active === 1 ? '1 session' : `${active} sessions`} on the old version.` : `${first}.`
}
