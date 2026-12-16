import { useRef } from 'react'

import styles from './lab.module.css'

import type { OwnPicture, PictureFrom } from './ownPicture'

const CHOICES: readonly { from: PictureFrom; label: string }[] = [
  { from: 'station', label: 'Station' },
  { from: 'file', label: 'Your file' },
  { from: 'camera', label: 'Camera' },
]

export function PictureChoice({ own }: { own: OwnPicture }) {
  const input = useRef<HTMLInputElement>(null)
  const press = (from: PictureFrom) =>
    from === 'station'
      ? own.station()
      : from === 'camera'
        ? own.camera()
        : input.current?.click()
  return (
    <div
      className={styles.pictureChoice}
      role="radiogroup"
      aria-label="Picture"
    >
      {CHOICES.map(({ from, label }) => (
        <button
          key={from}
          type="button"
          role="radio"
          aria-checked={own.from === from}
          onClick={() => press(from)}
        >
          {label}
        </button>
      ))}
      <input
        ref={input}
        type="file"
        accept="video/*,image/*"
        hidden
        onChange={e => {
          const file = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (file !== undefined) own.openFile(file)
        }}
      />
    </div>
  )
}
