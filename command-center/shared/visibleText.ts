// oxlint-disable-next-line no-control-regex
export const ANSI = /(?:\u001b(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001b]*(?:\u0007|\u001b\\)?|[P^_X][^\u001b]*(?:\u001b\\)?|[@-Z\\-_])|\u009b[0-?]*[ -/]*[@-~])/g
// C0 except tab and newline, DEL, C1, soft hyphen, zero-width characters, the bidirectional controls that can reorder
// text, line and paragraph separators, invisible operators and deprecated format characters, the invisible fillers
// (combining grapheme joiner, Hangul fillers, Mongolian vowel separator), the interlinear annotation and object
// replacement characters, the BOM, the Unicode tag block and variation selectors 17 to 256 (hidden text). U+FE00 to
// U+FE0F stay: they select emoji presentation. The 8-bit C1 CSI (U+009B) goes with its parameters in `ANSI`.
// oxlint-disable-next-line no-control-regex, no-misleading-character-class
export const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\u3164\ufeff\uffa0\ufff9-\ufffc\u{e0000}-\u{e007f}\u{e0100}-\u{e01ef}]/gu


// Marks that draw nothing on their own: variation selectors, the braille blank and every combining mark (`\p{M}`).
// oxlint-disable-next-line no-misleading-character-class
const NO_INK = /[\ufe00-\ufe0f\u2800\p{M}\s]/gu

/** Whether Juan could see anything in `text`: false for blanks, zero-width and filler characters, and a lone accent or variation selector. A letter with an accent, or an emoji with a selector, is visible. */
export function hasVisibleText(text: string): boolean {
  return text.replace(ANSI, '').replace(CONTROL, '').replace(NO_INK, '') !== ''
}
