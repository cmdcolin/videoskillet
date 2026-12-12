import { useEffect, useRef, useState } from 'react'

import { DEFAULT_CONTROLS } from '../../core/controls'
import styles from '../lab.module.css'
import { COLOUR_WALKS, NEGATIVE_ZEBRA, WARM_TORN_SHADOWS, wear } from '../looks'

import type { StoryProps } from '../story'

const LOOKS = [
  { name: 'colour walk', look: COLOUR_WALKS },
  { name: 'torn shadows', look: WARM_TORN_SHADOWS },
  { name: 'negative zebra', look: NEGATIVE_ZEBRA },
] as const

export function BoothPanel({ engine, showPicture, showPortrait }: StoryProps) {
  const [chosen, setChosen] = useState(0)
  const [cameraError, setCameraError] = useState('')
  const stream = useRef<MediaStream | null>(null)

  useEffect(() => {
    wear(engine, LOOKS[chosen]!.look)
  }, [engine, chosen])

  const stopCamera = () => {
    stream.current?.getTracks().forEach(t => t.stop())
    stream.current = null
  }

  const backToPortrait = () => {
    stopCamera()
    showPortrait()
  }

  useEffect(
    () => () => {
      if (stream.current !== null) backToPortrait()
    },
    // oxlint-disable-next-line react/exhaustive-deps
    [],
  )

  const explain = (e: unknown) =>
    setCameraError(e instanceof Error ? e.message : String(e))

  const startCamera = () => {
    if (!window.isSecureContext) {
      setCameraError('This page needs a secure connection to use a camera.')
    } else {
      navigator.mediaDevices
        .getUserMedia({ video: true })
        .then(media => {
          stopCamera()
          stream.current = media
          const el = document.createElement('video')
          el.muted = true
          el.playsInline = true
          el.srcObject = media
          showPicture({ kind: 'video', el })
          setCameraError('')
          return el.play()
        })
        .catch(explain)
    }
  }

  const openFile = (file: File | undefined) => {
    if (file !== undefined) {
      stopCamera()
      createImageBitmap(file).then(
        bitmap => {
          showPicture({ kind: 'image', bitmap })
          setCameraError('')
        },
        () => setCameraError('That file could not be read as a picture.'),
      )
    }
  }

  return (
    <div className={styles.booth}>
      <div className={styles.row}>
        <button type="button" onClick={startCamera}>
          Use camera
        </button>
        <label className={styles.fileButton}>
          Open a photo
          <input
            type="file"
            accept="image/*"
            onChange={e => openFile(e.currentTarget.files?.[0])}
          />
        </label>
        <button type="button" onClick={backToPortrait}>
          Portrait
        </button>
        <button
          type="button"
          className={styles.hold}
          onContextMenu={e => e.preventDefault()}
          onPointerDown={() => engine.preview({ ...DEFAULT_CONTROLS })}
          onPointerUp={() => engine.preview(null)}
          onPointerCancel={() => engine.preview(null)}
          onPointerLeave={() => engine.preview(null)}
          onKeyDown={e => {
            if (e.key === ' ' || e.key === 'Enter')
              engine.preview({ ...DEFAULT_CONTROLS })
          }}
          onKeyUp={() => engine.preview(null)}
          onBlur={() => engine.preview(null)}
        >
          Hold for clean
        </button>
      </div>
      <div className={`${styles.row} ${styles.choice}`}>
        {LOOKS.map((l, i) => (
          <button
            key={l.name}
            type="button"
            aria-pressed={i === chosen}
            onClick={() => setChosen(i)}
          >
            {l.name}
          </button>
        ))}
      </div>
      {cameraError === '' ? null : (
        <p className={styles.error}>{cameraError}</p>
      )}
    </div>
  )
}
