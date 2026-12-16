import styles from './lab.module.css'
import { rovingKeyDown, rovingTabIndex } from './roving'

export function ChoiceGroup(props: {
  label: string
  options: string[]
  value: number
  onChange: (value: number) => void
}) {
  return (
    <div
      className={`${styles.row} ${styles.choice}`}
      role="radiogroup"
      aria-label={props.label}
      onKeyDown={rovingKeyDown(
        props.value,
        props.options.length,
        props.onChange,
      )}
    >
      {props.options.map((option, i) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={props.value === i}
          tabIndex={rovingTabIndex(props.value, props.options.length, i)}
          onClick={() => props.onChange(i)}
        >
          {option}
        </button>
      ))}
    </div>
  )
}
