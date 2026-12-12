import styles from './lab.module.css'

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
    >
      {props.options.map((option, i) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={props.value === i}
          aria-pressed={props.value === i}
          onClick={() => props.onChange(i)}
        >
          {option}
        </button>
      ))}
    </div>
  )
}
