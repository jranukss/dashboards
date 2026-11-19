import { useEffect, useRef, useState } from 'react'
import { cx } from '../model'
import { Button } from '../atoms/Button'

export interface CodeBlockProps {
  code: string
  language?: string
  onCopy?: () => void
  className?: string
}

/** A fenced code block with its language and a Copy button (reads Copied for 2 s). The code is a focusable, named scroll region. */
export function CodeBlock({ code, language, onCopy, className }: CodeBlockProps) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const done = () => {
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 2000)
    onCopy?.()
  }
  const copy = () => {
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(code).then(done, () => {})
    else done()
  }

  return (
    <div className={cx('cc-code', className)}>
      <div className="cc-code__head">
        <span className="cc-code__lang mono-sm">{language || 'text'}</span>
        <Button size="sm" variant="ghost" icon={copied ? 'check' : 'copy'} onClick={copy} aria-label={copied ? 'Copied' : 'Copy code'}>
          {copied ? 'Copied' : 'Copy'}
        </Button>
        <span className="cc-sr" role="status">
          {copied ? 'Copied to clipboard' : ''}
        </span>
      </div>
      <pre className="cc-code__pre mono" tabIndex={0} role="region" aria-label={`Code${language ? `: ${language}` : ''}; use arrow keys to scroll`}>
        <code>{code}</code>
      </pre>
    </div>
  )
}
