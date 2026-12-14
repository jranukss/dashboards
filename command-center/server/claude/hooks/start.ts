/**
 * The hooks installer as the server uses it: the first run on a start, and the install and remove
 * that Settings (T12.05) calls. Each keeps `meta.hooks` in the store as the record of what it did.
 * Every account's Claude home gets the same entries (T21.04, R-ACC-5): its record is `meta.accountHooks[accountId]`,
 * and one home failing never stops the others.
 */
import { SYSTEM_ACCOUNT } from '../../../shared/accounts.ts'
import type { HooksHome, HooksRecord } from '../../../shared/model.ts'
import type { Store } from '../../store/store.ts'
import type { HomeEntry } from '../accounts/homes.ts'
import { REASON, inApp, install, refreshCommand, removeConfig, removeEntries, writeSupport } from './install.ts'
import type { HooksPlace, InstallOptions } from './install.ts'

export interface HooksContext extends HooksPlace {
  store: Store
  /** The port the server listens on. */
  port: number
  /** Where a failure is reported, with the reason only. */
  log?: (message: string) => void
  /** Every Claude home (`claudeHomeEntries`), read each time: accounts come and go. Without it, System default's `claudeHome` alone. */
  homes?: () => HomeEntry[]
}

/** One home to put hooks in, with where its record is kept. */
interface Target extends HomeEntry {
  record: HooksRecord | undefined
}

/** Every home hooks go in: System default's first, then each account's, with the record of the last run. */
function targets(ctx: HooksContext): Target[] {
  const { hooks, accountHooks } = ctx.store.get().meta
  const accounts = (ctx.homes?.() ?? []).filter((e) => e.accountId !== SYSTEM_ACCOUNT)
  return [{ accountId: SYSTEM_ACCOUNT, home: ctx.claudeHome, record: hooks }, ...accounts.map((e) => ({ ...e, record: accountHooks?.[e.accountId] }))]
}

const place = (ctx: HooksContext, target: Target): InstallOptions => ({ ...ctx, claudeHome: target.home, previous: target.record })

const keep = (store: Store, accountId: string, record: HooksRecord) =>
  store.apply((draft) => {
    if (accountId === SYSTEM_ACCOUNT) draft.meta.hooks = record
    else (draft.meta.accountHooks ??= {})[accountId] = record
  })

const named = (accountId: string) => (accountId === SYSTEM_ACCOUNT ? '' : ` for account ${accountId}`)

async function installIn(ctx: HooksContext, target: Target): Promise<HooksRecord> {
  const record = await install(place(ctx, target))
  keep(ctx.store, target.accountId, record)
  // An account home that is not made yet is waited for, not reported on every start.
  if (record.state === 'failed' && !(target.accountId !== SYSTEM_ACCOUNT && record.reason === REASON.noHome)) ctx.log?.(`could not install the hooks${named(target.accountId)}: ${record.reason}`)
  return record
}

/** The first failure of `records`, else the first record: what Settings shows as the answer to Install hooks or Remove hooks. */
const answer = (records: HooksRecord[]): HooksRecord => records.find((r) => r.state === 'failed') ?? records[0]!

/** Install hooks: adds ours in every home, whatever the records say, and records each outcome. Answers System default's, or the first failure. */
export async function installHooks(ctx: HooksContext): Promise<HooksRecord> {
  const records: HooksRecord[] = []
  for (const target of targets(ctx)) records.push(await installIn(ctx, target))
  return answer(records)
}

/** The same for the account that was just added, when hooks are wanted: not after Juan removed them (Q-044). */
export async function installAccountHooks(ctx: HooksContext, accountId: string): Promise<HooksRecord | undefined> {
  const [system, ...accounts] = targets(ctx)
  const target = accounts.find((t) => t.accountId === accountId)
  if (!target || system?.record?.state === 'removed') return undefined
  return installIn(ctx, target)
}

/** Remove hooks: takes ours out of every home and records `removed` for each that went; a home that failed keeps its record. The secret goes once every home is clean. */
export async function removeHooks(ctx: HooksContext): Promise<HooksRecord> {
  const all = targets(ctx)
  const records: HooksRecord[] = []
  for (const target of all) records.push(await removeEntries(place(ctx, target)))
  if (records.every((r) => r.state === 'removed')) {
    const reason = await removeConfig(ctx.dataDir)
    if (reason) {
      ctx.log?.(`could not remove the hooks: ${reason}`)
      return { state: 'failed', at: records[0]!.at, reason }
    }
  }
  records.forEach((record, i) => {
    const { accountId } = all[i]!
    if (record.state === 'removed') keep(ctx.store, accountId, record)
    else ctx.log?.(`could not remove the hooks${named(accountId)}: ${record.reason}`)
  })
  return answer(records)
}

/** Each home's hooks, for `GET /api/hooks`: what the installer last did there. */
export function hooksHomes(ctx: HooksContext): HooksHome[] {
  return targets(ctx).map(({ accountId, home, record }) => ({ accountId, home, state: record?.state ?? 'not-installed', ...(record?.reason !== undefined && { reason: record.reason }) }))
}

/**
 * What a server start does, home by home. No record: install (first run, Q-042), and for an account the same unless
 * Juan removed System default's. `removed`: nothing, ever (Q-044). `installed`: the script and port are rewritten; in the
 * app, our entries are also brought up to date when their command differs (moved app, new data folder, T14.06), and
 * nothing else in the settings file is touched. `failed`: only a file that changed while we wrote it is retried, and an
 * account home that was not made yet; any other reason waits for Install hooks.
 */
export async function startHooks(ctx: HooksContext): Promise<void> {
  const all = targets(ctx)
  const removedByJuan = all[0]?.record?.state === 'removed'
  let supported = false
  for (const target of all) {
    const { record } = target
    const isAccount = target.accountId !== SYSTEM_ACCOUNT
    const retry = record?.state === 'failed' && (record.reason === REASON.changed || (isAccount && record.reason === REASON.noHome))
    if ((!record && !(isAccount && removedByJuan)) || retry) await installIn(ctx, target)
    else if (record?.state === 'installed') {
      if (!supported) {
        supported = true
        await writeSupport(ctx.dataDir, ctx.port).catch(() => ctx.log?.(`could not refresh the hook script: ${REASON.unwritable}`))
      }
      const reason = inApp(ctx) ? await refreshCommand({ ...ctx, claudeHome: target.home }) : undefined
      if (reason) ctx.log?.(`could not update the hook commands${named(target.accountId)}: ${reason}`)
    }
  }
}
