import type { KeyboardEvent } from 'react'

const STEP: Record<string, number> = {
  ArrowLeft: -1,
  ArrowUp: -1,
  ArrowRight: 1,
  ArrowDown: 1,
}

// The tab stop of a radio group: the checked option, or the first one when
// nothing is checked. Every other option takes focus only from the arrow keys.
export const rovingTabIndex = (value: number, count: number, i: number) =>
  i === (value >= 0 && value < count ? value : 0) ? 0 : -1

// The keyboard of a radio group. The arrow keys pick the previous or next
// option and wrap at the ends, and Home and End pick the first and last. Focus
// follows the pick and the next key moves on from the focused option. An option
// in `focusOnly` opens something, such as a file dialog, so the keys only focus
// it and Enter or Space opens it. Attach it to the element that holds the
// radios.
export const rovingKeyDown =
  (
    value: number,
    count: number,
    pick: (i: number) => void,
    focusOnly: readonly number[] = [],
  ) =>
  (e: KeyboardEvent<HTMLElement>) => {
    const step = STEP[e.key]
    const radios = [
      ...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]'),
    ]
    const focused = radios.findIndex(r => r === e.target)
    const from =
      focused >= 0 ? focused : value >= 0 && value < count ? value : 0
    const to =
      step !== undefined
        ? (from + step + count) % count
        : e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? count - 1
            : null
    if (to === null || count === 0) return
    e.preventDefault()
    if (to !== value && !focusOnly.includes(to)) pick(to)
    radios[to]?.focus()
  }
