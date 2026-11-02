import { useId } from 'react'
import { Button } from '../../ds/atoms/Button'
import { TextArea } from '../../ds/atoms/TextArea'
import { Dialog } from '../../ds/organisms/Dialog'

/** Shown when the browser blocks the clipboard: the report in a read-only box with its text selected, ready for Ctrl+C. */
export function CopyFallbackDialog({ title, text, onClose }: { title: string; text: string; onClose: () => void }) {
  const id = useId()
  return (
    <Dialog
      open
      size="form"
      title={title}
      description="Your browser blocked the clipboard. Press Ctrl+C to copy this text."
      onClose={onClose}
      footer={<Button variant="primary" onClick={onClose}>Done</Button>}
    >
      <TextArea id={id} aria-label="Report" readOnly rows={8} value={text} onFocus={(e) => e.currentTarget.select()} />
    </Dialog>
  )
}
