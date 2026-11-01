let carry = false

/** Asks the next project tab strip to take focus on its active tab. For a switch whose focused element is not the old tab (the Discard dialog's button). */
export function carryTabFocus() {
  carry = true
  setTimeout(() => {
    carry = false
  })
}

/** True once per `carryTabFocus`. */
export function takeCarriedTabFocus(): boolean {
  const was = carry
  carry = false
  return was
}
