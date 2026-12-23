import { cx } from './cx'
import ui from './ui.module.css'

import type { ButtonHTMLAttributes } from 'react'

// The quiet outlined button. `icon` squares it for a single glyph.
export function Button(
  props: ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'outline' | 'icon'
  },
) {
  const { variant, className, ...rest } = props
  return (
    <button
      {...rest}
      className={cx(
        variant === 'icon' ? ui.outlineIcon : ui.outline,
        className,
      )}
    />
  )
}
