import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { cx, type ProjectColor } from '../model'
import { ColorDot } from '../atoms/ColorDot'

export interface ComboboxOption {
  value: string
  label: string
  /** A project colour name or CSS colour: shows a dot before the label. */
  color?: ProjectColor | (string & {})
}

export interface ComboboxProps {
  options: Array<string | ComboboxOption>
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
  placeholder?: string
  /** Shown when the typed text matches nothing; "No project matches" by default. */
  emptyText?: string
  id?: string
  disabled?: boolean
  defaultOpen?: boolean
  openOnFocus?: boolean
  /** Danger border and `aria-invalid` on the input; the error text comes from the Field. */
  invalid?: boolean
  'aria-invalid'?: boolean | 'true' | 'false'
  'aria-describedby'?: string
  className?: string
}

/**
 * A searchable picker for long lists (more than 12 options; otherwise Select): ARIA 1.2 combobox with a
 * listbox. Type to filter, arrows move, Enter picks. Escape closes and keeps what was typed; leaving the
 * field closes it and puts the chosen option's label back.
 */
export function Combobox({ options, value, defaultValue, onChange, placeholder = 'Type to find a project', emptyText = 'No project matches', id, disabled, defaultOpen, openOnFocus, invalid, 'aria-invalid': ariaInvalid, 'aria-describedby': describedBy, className }: ComboboxProps) {
  const opts: ComboboxOption[] = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o))
  const generated = useId()
  const base = id ?? generated
  const [own, setOwn] = useState(defaultValue)
  const chosen = value !== undefined ? value : own
  const selected = opts.find((o) => o.value === chosen)
  const [text, setText] = useState(selected?.label ?? '')
  const [syncedLabel, setSyncedLabel] = useState(selected?.label)
  // The text follows the chosen option when the parent changes the value.
  if (selected?.label !== syncedLabel) {
    setSyncedLabel(selected?.label)
    setText(selected?.label ?? '')
  }
  const [open, setOpen] = useState(!!defaultOpen)
  const [typed, setTyped] = useState(false)
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)

  const needle = text.trim().toLowerCase()
  const shown = typed && needle ? opts.filter((o) => o.label.toLowerCase().includes(needle)) : opts
  const activeOption = open ? shown[active] : undefined

  useEffect(() => {
    const row = listRef.current?.children[active] as HTMLElement | undefined
    const list = listRef.current
    if (!row || !list) return
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop
    else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight
  }, [active, open])

  const openAt = (list: ComboboxOption[]) => {
    setActive(Math.max(0, list.findIndex((o) => o.value === chosen)))
    setOpen(true)
  }
  const pick = (o: ComboboxOption) => {
    setOwn(o.value)
    setText(o.label)
    setTyped(false)
    setOpen(false)
    onChange?.(o.value)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) openAt(shown)
      else setActive(e.key === 'ArrowDown' ? Math.min(active + 1, shown.length - 1) : Math.max(active - 1, 0))
    } else if (e.key === 'Enter' && open) {
      e.preventDefault()
      if (shown[active]) pick(shown[active])
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
    }
  }

  return (
    <div className={cx('cc-combo', className)} onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return
        setOpen(false)
        setTyped(false)
        setText(selected?.label ?? '')
      }}>
      <input
        id={base}
        className="cc-input cc-focus"
        role="combobox"
        aria-expanded={open ? 'true' : 'false'}
        aria-controls={`${base}-list`}
        aria-autocomplete="list"
        aria-activedescendant={activeOption ? `${base}-opt-${active}` : undefined}
        aria-describedby={describedBy}
        aria-invalid={invalid ? 'true' : ariaInvalid}
        value={text}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete="off"
        onChange={(e) => {
          setText(e.target.value)
          setTyped(true)
          setActive(0)
          setOpen(true)
        }}
        onKeyDown={onKeyDown}
        onClick={() => !open && openAt(shown)}
        onFocus={() => openOnFocus && !open && openAt(shown)}
      />
      {open ? (
        <ul id={`${base}-list`} ref={listRef} role="listbox" tabIndex={-1} aria-label="Options" className="cc-combo__list">
          {shown.length ? (
            shown.map((o, i) => (
              <li
                key={o.value}
                id={`${base}-opt-${i}`}
                role="option"
                aria-selected={i === active ? 'true' : 'false'}
                className={cx('cc-combo__opt', i === active && 'cc-combo__opt--active')}
                onMouseDown={(e) => {
                  e.preventDefault()
                  pick(o)
                }}
              >
                {o.color ? <ColorDot color={o.color} size={8} /> : null}
                {o.label}
              </li>
            ))
          ) : (
            <li role="option" aria-disabled="true" aria-selected="false" className="cc-combo__none caption">{emptyText}</li>
          )}
        </ul>
      ) : null}
      <span className="cc-sr" role="status">{open ? (shown.length ? `${shown.length} ${shown.length === 1 ? 'option' : 'options'} available` : 'No matches') : ''}</span>
    </div>
  )
}
