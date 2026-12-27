// Reads the picture on A at the size a sound has room for.

import { coverFit43 } from '../core/gpu/sources'
import { drawable, pictureOnSet, ready } from './watch'

import type { Format } from './soundPicture'
import type { Picture } from './useLabEngine'

const sizeOf = (picture: Picture): [wide: number, high: number] =>
  picture.kind === 'image'
    ? [picture.bitmap.width, picture.bitmap.height]
    : [picture.el.videoWidth, picture.el.videoHeight]

// Reads a picture cropped to 4:3, or gives null for one whose pixels the browser
// keeps from the page.
const createEye = ({ wide, high }: Format) => {
  const canvas = document.createElement('canvas')
  canvas.width = wide
  canvas.height = high
  const g = canvas.getContext('2d', { willReadFrequently: true })
  // A see-through picture would otherwise lie over the frame before it.
  if (g !== null) g.globalCompositeOperation = 'copy'
  return (picture: Picture) => {
    if (g === null) return null
    try {
      g.drawImage(
        drawable(picture),
        ...coverFit43(...sizeOf(picture)),
        0,
        0,
        wide,
        high,
      )
      return g.getImageData(0, 0, wide, high).data
    } catch {
      return null
    }
  }
}

// `onRefused` is called once for each picture whose pixels the browser keeps
// back.
export const createReader = (format: Format, onRefused: () => void) => {
  let eye = createEye(format)
  let refused: Picture | null = null

  // The picture on A, or null while there is none to read.
  const onA = () => {
    const picture = pictureOnSet()
    return picture === null || picture === refused || !ready(picture)
      ? null
      : picture
  }

  const read = (picture: Picture) => {
    const rgba = eye(picture)
    if (rgba !== null) return rgba
    refused = picture
    // A canvas that has held such a picture never gives its pixels up again.
    eye = createEye(format)
    onRefused()
    return null
  }

  return {
    onA,
    read,
    now: () => {
      const picture = onA()
      return picture === null ? null : read(picture)
    },
  }
}
