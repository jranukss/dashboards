import { useFields } from '../../data/cache.ts'
import { send } from '../../data/commands.ts'
import { Button } from '../../ds/atoms/Button'
import { Banner } from '../../ds/organisms/Banner'
import { POLLING_TAIL, noticeFor } from './hooksText.ts'

/**
 * The one-time notice on Home (flows/install-claude-hooks.md, First run step 3): the hooks were added, or could not be.
 * Close is remembered in the store, so it never shows again.
 */
export function HooksNotice() {
  const { meta } = useFields()
  const notice = noticeFor(meta?.hooks, meta?.hooksNoticeClosed)
  if (!notice) return null
  // The Close button goes away with the notice, so focus goes to the page, as the shell does when a menu or dialog closes.
  const close = () => {
    document.getElementById('cc-main')?.focus()
    void send({ type: 'meta.closeHooksNotice', payload: {} })
  }
  const open = (
    <Button size="sm" href="/settings#claude">
      Open Settings
    </Button>
  )
  return notice.tone === 'warning' ? (
    <Banner tone="warning" action={open} onClose={close}>{`Couldn't add hooks to Claude Code: its ${notice.reason}. ${POLLING_TAIL}`}</Banner>
  ) : (
    <Banner tone="neutral" title="Command Center added its hooks to Claude Code." action={open} onClose={close}>
      Tasks now update the moment Claude starts, stops or asks. Your own hooks were not changed.
    </Banner>
  )
}
