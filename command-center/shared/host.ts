/** `GET /api/host`: the background helper as Settings → Machine shows it (T20.02, C-HLP-1 to C-HLP-3). */
export interface HostInfo {
  version: string
  pid: number
  /** When this helper started, in epoch milliseconds. */
  startedAt: number
  /** The helper's own log, `data/logs/host.log`. */
  logPath: string
  dataPath: string
  /** Claude sessions working or waiting on Juan: the number the Machine row, the confirms and the sidebar line all use. Idle ones are not counted. */
  activeSessions: number
  /** Of those, the ones waiting on Juan's answer: a stop cancels their requests (C-HLP-7). */
  waitingSessions: number
}
