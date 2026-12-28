import { useRef, useState } from 'react'

import type { Picture } from './useLabEngine'

export type PictureFrom = 'station' | 'file' | 'camera'

const FILE_FAILED = 'That file could not be played as a video or a picture.'
const URL_FAILED = 'That link could not be played as a video.'
const CAMERA_FAILED =
  'The camera did not open. Allow this page to use a camera and pick Camera again.'

const loopingVideo = () => {
  const el = document.createElement('video')
  el.muted = true
  el.loop = true
  el.playsInline = true
  return el
}

// `put` also hears the link a picture came from.
export function useOwnPicture(
  put: (picture: Picture | null, link: string | null) => void,
  warn: (message: string | null) => void,
) {
  const [from, setFrom] = useState<PictureFrom>('station')
  const release = useRef(() => {})

  const take = (
    next: PictureFrom,
    picture: Picture | null,
    free: () => void,
    link: string | null = null,
  ) => {
    release.current()
    release.current = free
    setFrom(next)
    put(picture, link)
    if (picture !== null) warn(null)
  }

  const station = () => take('station', null, () => {})

  const openFile = (file: File) => {
    if (file.type.startsWith('video/')) {
      const url = URL.createObjectURL(file)
      const el = loopingVideo()
      el.src = url
      el.play().then(
        () =>
          take('file', { kind: 'video', el }, () => {
            el.pause()
            URL.revokeObjectURL(url)
          }),
        () => {
          URL.revokeObjectURL(url)
          warn(FILE_FAILED)
        },
      )
    } else {
      createImageBitmap(file).then(
        bitmap => take('file', { kind: 'image', bitmap }, () => bitmap.close()),
        () => warn(FILE_FAILED),
      )
    }
  }

  // A video from a link, which a host has to let this page read.
  const openUrl = (url: string) => {
    const el = loopingVideo()
    el.crossOrigin = 'anonymous'
    el.src = url
    el.play().then(
      () => take('file', { kind: 'video', el }, () => el.pause(), url),
      () => warn(URL_FAILED),
    )
  }

  const camera = () => {
    if (!window.isSecureContext) {
      warn('This page needs a secure connection to use a camera.')
    } else {
      navigator.mediaDevices.getUserMedia({ video: true }).then(
        media => {
          const el = loopingVideo()
          el.srcObject = media
          void el.play()
          take('camera', { kind: 'video', el }, () =>
            media.getTracks().forEach(t => t.stop()),
          )
        },
        () => warn(CAMERA_FAILED),
      )
    }
  }

  return { from, station, openFile, openUrl, camera }
}

export type OwnPicture = ReturnType<typeof useOwnPicture>
