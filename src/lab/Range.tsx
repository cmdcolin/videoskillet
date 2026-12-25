import { useMediaQuery, useTouchTrack } from '../ui/LabDiagram'
import styles from './lab.module.css'

import type { InputHTMLAttributes } from 'react'

type Passed = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'min' | 'max' | 'step' | 'value' | 'onChange'
>

// A fader. A finger moves it only once it travels sideways, so a swipe up or
// down over one scrolls the page and leaves the value where it was.
export function Range({
  min,
  max,
  step,
  value,
  onTurn,
  className,
  ...rest
}: Passed & {
  min: number
  max: number
  step: number
  value: number
  onTurn: (value: number) => void
}) {
  const coarse = useMediaQuery('(pointer: coarse)')
  const { input, handlers } = useTouchTrack({
    onFraction: t =>
      onTurn(
        Number((min + Math.round((t * (max - min)) / step) * step).toFixed(4)),
      ),
  })
  return (
    <span
      className={`${styles.range} ${className ?? ''}`}
      {...(coarse ? handlers : {})}
    >
      <input
        ref={input}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={e => onTurn(Number(e.currentTarget.value))}
        {...rest}
      />
    </span>
  )
}
