import { useRef } from 'react'

import { ToggleButtonGroup } from '../ui/LabDiagram'
import styles from './lab.module.css'

import type { OwnPicture, PictureFrom } from './ownPicture'

const CHOICES: readonly { from: PictureFrom; label: string }[] = [
  { from: 'station', label: 'Station' },
  { from: 'file', label: 'Your file' },
  { from: 'camera', label: 'Camera' },
]

// Your file opens a file dialog and Camera asks for the camera, so the arrow
// keys only move focus onto them.
const ASKS = CHOICES.flatMap(({ from }, i) => (from === 'station' ? [] : [i]))

export function PictureChoice({ own }: { own: OwnPicture }) {
  const input = useRef<HTMLInputElement>(null)
  const press = (from: PictureFrom) =>
    from === 'station'
      ? own.station()
      : from === 'camera'
        ? own.camera()
        : input.current?.click()
  return (
    <div className={styles.pictureChoice}>
      <ToggleButtonGroup
        label="Picture"
        options={CHOICES.map(c => c.label)}
        value={CHOICES.findIndex(c => c.from === own.from)}
        focusOnly={ASKS}
        onChange={i => press(CHOICES[i]!.from)}
      />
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
