import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import type * as DS from '../../../design/system/project/components/index'
import { Button, type ButtonProps } from './atoms/Button'
import { ColorDot, type ColorDotProps } from './atoms/ColorDot'
import { DateInput, type DateInputProps } from './atoms/DateInput'
import { Icon, type IconProps } from './atoms/Icon'
import { IconButton, type IconButtonProps } from './atoms/IconButton'
import { Kbd, type KbdProps } from './atoms/Kbd'
import { LiveDot, type LiveDotProps } from './atoms/LiveDot'
import { Select, type SelectProps } from './atoms/Select'
import { Skeleton, type SkeletonProps } from './atoms/Skeleton'
import { StatusBadge, type StatusBadgeProps } from './atoms/StatusBadge'
import { Swatch, type SwatchProps } from './atoms/Swatch'
import { Tag, type TagProps } from './atoms/Tag'
import { TextArea, type TextAreaProps } from './atoms/TextArea'
import { TextInput, type TextInputProps } from './atoms/TextInput'
import { icons, type IconName } from './icons'

/*
 * AC 2: the props of the ported components match design/system/project/components/index.d.ts
 * (1792460871-f248), for the T03.02 and T03.03 atoms. `tsc -b` (npm run typecheck) fails if either side drifts: every type below
 * must be assignable both ways with the same prop names, and the samples typed from the d.ts must be accepted by the port.
 */
type Mutual<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
/** Assignable both ways and the same prop names (an extra optional prop is assignable, so names are compared too). */
type Same<A, B> = Mutual<A, B> extends true ? Mutual<keyof A, keyof B> : false
const same = <T extends true>(): T | undefined => undefined

same<Same<IconName, DS.IconName>>()
same<Same<IconProps, DS.IconProps>>()
same<Same<ButtonProps, DS.ButtonProps>>()
same<Same<IconButtonProps, DS.IconButtonProps>>()
same<Same<StatusBadgeProps, DS.StatusBadgeProps>>()
same<Same<TagProps, DS.TagProps>>()
same<Same<ColorDotProps, DS.ColorDotProps>>()
same<Same<LiveDotProps, DS.LiveDotProps>>()
same<Same<KbdProps, DS.KbdProps>>()
same<Same<TextInputProps, DS.TextInputProps>>()
same<Same<TextAreaProps, DS.TextAreaProps>>()
same<Same<SelectProps, DS.SelectProps>>()
same<Same<SwatchProps, DS.SwatchProps>>()
same<Same<DateInputProps, DS.DateInputProps>>()
same<Same<SkeletonProps, DS.SkeletonProps>>()

const samples = {
  icon: { name: 'alert', size: 12, strokeWidth: 1.5, label: 'Overdue', className: 'x' } satisfies DS.IconProps,
  button: { variant: 'primary', size: 'lg', icon: 'play', iconAfter: 'chevronDown', href: '/x', target: '_blank', rel: 'noopener', loading: true, children: 'Start in Claude' } satisfies DS.ButtonProps,
  iconButton: { icon: 'close', label: 'Close', variant: 'ghost', size: 'sm', loading: false, disabled: true } satisfies DS.IconButtonProps,
  statusBadge: { status: 'waiting', children: 'Waiting', className: 'x' } satisfies DS.StatusBadgeProps,
  tag: { tone: 'outline', mono: true, icon: 'book', title: 'CLAUDE.md', children: 'CLAUDE.md' } satisfies DS.TagProps,
  colorDot: { color: 'teal', size: 12, faded: true } satisfies DS.ColorDotProps,
  liveDot: { tone: 'waiting', pulse: true } satisfies DS.LiveDotProps,
  kbd: { children: 'Ctrl K' } satisfies DS.KbdProps,
}

const formSamples = {
  textInput: { id: 'title', placeholder: 'Fix the login redirect', invalid: true, maxLength: 200, readOnly: false } satisfies DS.TextInputProps,
  textArea: { rows: 4, invalid: false, disabled: true, defaultValue: 'Details' } satisfies DS.TextAreaProps,
  select: { options: ['Pending', { value: 'progress', label: 'In progress' }], invalid: true, defaultValue: 'progress' } satisfies DS.SelectProps,
  swatch: { color: 'teal', selected: true, label: 'Teal', onClick: () => {}, onKeyDown: () => {}, tabIndex: 0, disabled: false, className: 'x' } satisfies DS.SwatchProps,
  dateInput: { id: 'due', value: '2026-10-23', onChange: () => {}, onClear: () => {}, clearLabel: 'Clear', invalid: true, disabled: false } satisfies DS.DateInputProps,
  skeleton: { lines: 2, width: '40%', height: 12, className: 'x' } satisfies DS.SkeletonProps,
}

test('T03.02 the sample props from index.d.ts render through the ported atoms', () => {
  const html = renderToStaticMarkup(
    createElement('div', null,
      createElement(Icon, samples.icon),
      createElement(Button, samples.button),
      createElement(IconButton, samples.iconButton),
      createElement(StatusBadge, samples.statusBadge),
      createElement(Tag, samples.tag),
      createElement(ColorDot, samples.colorDot),
      createElement(LiveDot, samples.liveDot),
      createElement(Kbd, samples.kbd),
    ),
  )
  for (const cls of ['cc-icon', 'cc-btn--primary', 'cc-btn--icon', 'cc-badge--waiting', 'cc-tag--outline', 'cc-dot', 'cc-live--pulse', 'cc-kbd']) {
    expect(html).toContain(cls)
  }
})

test('T03.03 the sample props from index.d.ts render through the ported atoms', () => {
  const html = renderToStaticMarkup(
    createElement('div', null,
      createElement(TextInput, formSamples.textInput),
      createElement(TextArea, formSamples.textArea),
      createElement(Select, formSamples.select),
      createElement(Swatch, formSamples.swatch),
      createElement(DateInput, formSamples.dateInput),
      createElement(Skeleton, formSamples.skeleton),
    ),
  )
  for (const cls of ['cc-input', 'cc-textarea', 'cc-select', 'cc-swatch', 'cc-date', 'cc-skel__bar', 'aria-invalid="true"', 'aria-checked="true"', 'aria-label="Clear due date"']) {
    expect(html).toContain(cls)
  }
})

test('T03.02 the icon set is the 32 names of CC.icons', () => {
  expect(icons).toHaveLength(32)
  expect(icons).toEqual(expect.arrayContaining(['settings', 'stop', 'alert', 'chevronDown', 'spark']))
})
