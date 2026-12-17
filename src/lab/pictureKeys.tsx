import { useRef } from 'react'

import type { OwnPicture, PictureFrom } from './ownPicture'

// The picture choices, for the row under the set.
export function usePictureKeys(own: OwnPicture) {
  const input = useRef<HTMLInputElement>(null)
  const press = (from: PictureFrom) => {
    if (from === 'station') own.station()
    else if (from === 'camera') own.camera()
    else input.current?.click()
  }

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

  return { press, fileInput }
}

export type PictureKeys = ReturnType<typeof usePictureKeys>
