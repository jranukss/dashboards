/** The words and numbers Home builds from the clock and the store (product/screens/home.md). */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const pad2 = (n: number) => String(n).padStart(2, '0')

/** Good morning 05:00 to 11:59, afternoon 12:00 to 17:59, evening 18:00 to 04:59, then ", Juan". */
export function greeting(now: Date): string {
  const hour = now.getHours()
  const part = hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : 'evening'
  return `Good ${part}, Juan`
}

/** "Saturday, October 17" */
export const dateLine = (now: Date) => `${WEEKDAYS[now.getDay()]}, ${MONTHS[now.getMonth()]} ${now.getDate()}`

/** The 24-hour clock, "14:05". */
export const clock = (now: Date) => `${pad2(now.getHours())}:${pad2(now.getMinutes())}`

/** The header's line (C-HOME-1): how many sessions wait for Juan, or the quiet one when nothing does. */
export const questionsText = (waiting: number) =>
  waiting === 0 ? 'Nothing needs you right now' : `Claude is waiting for you in ${waiting} ${waiting === 1 ? 'session' : 'sessions'}`

/** A project card's folder line: the last two folders of the path, whichever slash it uses. */
export const lastTwoFolders = (folder: string) => folder.split(/[\\/]+/).filter(Boolean).slice(-2).join('\\')
