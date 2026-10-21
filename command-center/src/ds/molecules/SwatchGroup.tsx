import { useId, useState } from 'react'
import { cx, projectColors, type ProjectColor } from '../model'
import { Swatch } from '../atoms/Swatch'
import { moveRadio } from './roving'

export interface SwatchGroupProps {
  value?: ProjectColor
  defaultValue?: ProjectColor
  onChange?: (color: ProjectColor) => void
  /** The visible heading and the group's name; "Color" by default. */
  label?: string
  /** Defaults to the six project colours. */
  colors?: ProjectColor[]
  /** For archived projects. */
  disabled?: boolean
  /** The id of the heading the group is named by. */
  id?: string
  className?: string
}

/** The project-colour picker: swatches as one radio group, one Tab stop, arrows move and select. */
export function SwatchGroup({ value, defaultValue, onChange, label = 'Color', colors, disabled, id, className }: SwatchGroupProps) {
  const palette = colors?.length ? colors : projectColors
  const [own, setOwn] = useState(defaultValue ?? palette[0])
  const generated = useId()
  const labelId = id ?? generated
  const current = value !== undefined ? value : own
  const stop = Math.max(0, palette.indexOf(current))
  const select = (c: ProjectColor) => {
    setOwn(c)
    onChange?.(c)
  }
  return (
    <div className={cx('cc-swatches', className)}>
      <span id={labelId} className="cc-swatches__label small">{label}</span>
      <div className="cc-swatches__row" role="radiogroup" aria-labelledby={labelId}>
        {palette.map((c, i) => (
          <Swatch
            key={c}
            color={c}
            selected={c === current}
            tabIndex={i === stop ? 0 : -1}
            disabled={disabled}
            onClick={() => select(c)}
            onKeyDown={(e) => moveRadio(e, i, palette.length, (n) => select(palette[n]))}
          />
        ))}
      </div>
    </div>
  )
}
