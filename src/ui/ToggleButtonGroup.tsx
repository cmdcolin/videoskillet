import { cx } from './cx'
import { rovingKeyDown, rovingTabIndex } from './roving'
import styles from './ToggleButtonGroup.module.css'

import type { ReactNode } from 'react'

// A discrete control: one button per option, index == value. Writes the same
// number a slider would, so MIDI, mod and presets treat it identically.
export function ToggleButtonGroup(props: {
  label: string
  options: string[]
  icons?: ReactNode[]
  // Icons with no words beside them. The options still name them to a screen
  // reader and in the tooltip.
  iconOnly?: boolean
  // The key that picks each option, shown after its name. The page listens for
  // them.
  keys?: readonly string[]
  value: number
  disabled?: boolean
  // Sitting in a control row's track column rather than on a line of its own,
  // where the group's own vertical margin would make the row taller than the
  // sliders it lines up with.
  dense?: boolean
  // Smaller segments sized to their words, for a quiet choice under a picture.
  small?: boolean
  // The sidebar's solid buttons: filled at rest, green for the chosen one.
  solid?: boolean
  // The cell a control row wants this in. A row is a grid and the switch is one
  // of its three items, so which area it lands in is the row's to say — see
  // Slider.module.css, where the narrow panel moves that area under the label.
  className?: string
  lit?: number
  // Options that open something, such as a file dialog. The arrow keys move
  // focus onto them without choosing them.
  focusOnly?: readonly number[]
  onChange: (v: number) => void
}) {
  return (
    <div
      className={cx(
        styles.group,
        props.dense === true && styles.dense,
        props.small === true && styles.small,
        props.solid === true && styles.solid,
        props.className,
      )}
      role="radiogroup"
      aria-label={props.label}
      onKeyDown={
        props.disabled === true
          ? undefined
          : rovingKeyDown(
              props.value,
              props.options.length,
              props.onChange,
              props.focusOnly,
            )
      }
    >
      {props.options.map((opt, i) => (
        <button
          key={opt}
          type="button"
          role="radio"
          aria-checked={props.value === i}
          tabIndex={rovingTabIndex(props.value, props.options.length, i)}
          className={cx(
            styles.button,
            props.icons !== undefined && styles.withIcon,
            props.value === i && (props.lit === i ? styles.lit : styles.on),
          )}
          disabled={props.disabled}
          aria-label={props.iconOnly === true ? opt : undefined}
          title={props.iconOnly === true ? opt : undefined}
          aria-keyshortcuts={props.keys?.[i]}
          onClick={() => props.onChange(i)}
        >
          {props.icons?.[i]}
          {props.iconOnly === true ? null : opt}
          {props.keys === undefined ? null : (
            <kbd aria-hidden="true">{props.keys[i]}</kbd>
          )}
        </button>
      ))}
    </div>
  )
}

// A lone switch in the same segment style, for an on/off that has one name
// rather than two named states. It lights while pressed.
export function ToggleButton(props: {
  label: string
  pressed: boolean
  disabled?: boolean
  onChange: (pressed: boolean) => void
}) {
  return (
    <div className={cx(styles.group, styles.lone)}>
      <button
        type="button"
        aria-pressed={props.pressed}
        className={cx(styles.button, props.pressed && styles.lit)}
        disabled={props.disabled}
        onClick={() => props.onChange(!props.pressed)}
      >
        {props.label}
      </button>
    </div>
  )
}
