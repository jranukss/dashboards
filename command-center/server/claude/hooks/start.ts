/**
 * The hooks installer as the server uses it: the first run on a start, and the install and remove
 * that Settings (T12.05) calls. Each keeps `meta.hooks` in the store as the record of what it did.
 */
import type { HooksRecord } from '../../../shared/model.ts'
import type { Store } from '../../store/store.ts'
import { REASON, inApp, install, refreshCommand, remove, writeSupport } from './install.ts'
import type { HooksPlace } from './install.ts'

export interface HooksContext extends HooksPlace {
  store: Store
  /** The port the server listens on. */
  port: number
  /** Where a failure is reported, with the reason only. */
  log?: (message: string) => void
}

const keep = (store: Store, record: HooksRecord) => store.apply((draft) => void (draft.meta.hooks = record))

/** Install hooks: adds ours, whatever the record says, and records the outcome. */
export async function installHooks(ctx: HooksContext): Promise<HooksRecord> {
  const record = await install({ ...ctx, previous: ctx.store.get().meta.hooks })
  keep(ctx.store, record)
  if (record.state === 'failed') ctx.log?.(`could not install the hooks: ${record.reason}`)
  return record
}

/** Remove hooks: takes ours out and records `removed`. A failure changes nothing, the record included. */
export async function removeHooks(ctx: HooksContext): Promise<HooksRecord> {
  const record = await remove({ ...ctx, previous: ctx.store.get().meta.hooks })
  if (record.state === 'removed') keep(ctx.store, record)
  else ctx.log?.(`could not remove the hooks: ${record.reason}`)
  return record
}

/**
 * What a server start does. No record: install (first run, Q-042). `removed`: nothing, ever (Q-044).
 * `installed`: the script and port are rewritten; in the app, our entries are also brought up to date
 * when their command differs (moved app, new data folder, T14.06), and nothing else in the settings file is touched. `failed`: only a
 * file that changed while we wrote it is retried; any other reason waits for Install hooks.
 */
export async function startHooks(ctx: HooksContext): Promise<void> {
  const record = ctx.store.get().meta.hooks
  if (!record || (record.state === 'failed' && record.reason === REASON.changed)) await installHooks(ctx)
  else if (record.state === 'installed') {
    await writeSupport(ctx.dataDir, ctx.port).catch(() => ctx.log?.(`could not refresh the hook script: ${REASON.unwritable}`))
    const reason = inApp(ctx) ? await refreshCommand(ctx) : undefined
    if (reason) ctx.log?.(`could not update the hook commands: ${reason}`)
  }
}
