import { useEffect, useRef } from 'react'

import type { OwnPicture, PictureFrom } from './ownPicture'

export const CHOICES: readonly { from: PictureFrom; label: string }[] = [
  { from: 'station', label: 'Station' },
  { from: 'file', label: 'Your file' },
  { from: 'camera', label: 'Camera' },
]

// Your file opens a file dialog and Camera asks for the camera, so the arrow
// keys only move focus onto them.
export const ASKS = CHOICES.flatMap(({ from }, i) =>
  from === 'station' ? [] : [i],
)

export const indexOf = (from: PictureFrom) =>
  CHOICES.findIndex(c => c.from === from)

// The picture choices, for the row under the set and for a remote's SOURCE
// INDEX key. Stepping goes on from the choice last asked for, so a file dialog
// closed with no file still moves the next step on to the camera.
export function usePictureKeys(own: OwnPicture) {
  const input = useRef<HTMLInputElement>(null)
  const asked = useRef(indexOf(own.from))

  useEffect(() => {
    asked.current = indexOf(own.from)
  }, [own.from])

  const press = (from: PictureFrom) => {
    asked.current = indexOf(from)
    if (from === 'station') own.station()
    else if (from === 'camera') own.camera()
    else input.current?.click()
  }

  const step = () => press(CHOICES[(asked.current + 1) % CHOICES.length]!.from)

  const fileInput = (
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
  )

  return { press, step, fileInput }
}

export type PictureKeys = ReturnType<typeof usePictureKeys>
