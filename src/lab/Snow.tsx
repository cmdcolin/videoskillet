import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import styles from './lab.module.css'
import { paintStatic, SHEET_H, SHEET_W, throwSheet } from './tvStatic'

import type { Engine } from '../core/gpu/pipeline'

// Static on the glass while the engine starts, which can take a second or two.
// The engine draws its own from then on, until the first clip arrives.
// It starts to fade on the engine's first frame, so nothing under it has to keep
// drawing before it goes.
export function Snow({ engine }: { engine: Engine | null }) {
  const [drawn, setDrawn] = useState(false)
  const [gone, setGone] = useState(false)
  const sheetRef = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const sheet = sheetRef.current
    const ctx = sheet?.getContext('2d') ?? null
    if (sheet === null || ctx === null) return undefined
    const field = ctx.createImageData(SHEET_W, SHEET_H)
    paintStatic(field.data)
    ctx.putImageData(field, 0, 0)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      return undefined
    const playing = throwSheet(sheet)
    return () => playing.cancel()
  }, [])
  useEffect(() => {
    if (engine === null || drawn) return undefined
    let frame = requestAnimationFrame(function look() {
      if (engine.frameNo() > 0) setDrawn(true)
      else frame = requestAnimationFrame(look)
    })
    return () => cancelAnimationFrame(frame)
  }, [engine, drawn])
  return gone ? null : (
    <div
      className={styles.snow}
      data-drawn={drawn}
      aria-hidden
      onAnimationEnd={() => setGone(true)}
    >
      <canvas ref={sheetRef} width={SHEET_W} height={SHEET_H} />
    </div>
  )
}
