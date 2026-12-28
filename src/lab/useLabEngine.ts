import { useEffect, useRef, useState } from 'react'

import { copyOr } from '../core/gpu/copyOr'
import { carryOver, superviseEngine } from '../core/gpu/engineSupervisor'
import { trace } from '../core/gpu/trace'
import { refused, useReport } from './report'
import { watchPicture } from './watch'

import type { EngineFatal, GpuFault } from '../core/gpu/engineSupervisor'
import type { Engine } from '../core/gpu/pipeline'
import type { Report } from './report'
import type { RefObject } from 'react'

export type Picture =
  | { kind: 'image'; bitmap: ImageBitmap }
  | { kind: 'video'; el: HTMLVideoElement }

const TV_STATIC = 1

// A set with nothing tuned in shows static. The first clip takes a second or
// two to arrive, and the static gives a feedback loop something to grow from.
export const show = (
  engine: Engine,
  picture: Picture | null,
  report: Report = () => {},
) => {
  if (picture?.kind === 'image') {
    engine.setVideoSource(null)
    const { bitmap } = picture
    const failed = copyOr(
      () => engine.setImageSource(bitmap, bitmap.width / bitmap.height),
      () => engine.setNoiseSource(TV_STATIC),
    )
    if (failed !== null) report('gpu', refused(failed), false)
  } else if (picture?.kind === 'video') {
    engine.setVideoSource(picture.el)
  } else engine.setNoiseSource(TV_STATIC)
}

export const handOver = (created: Engine, dead: Engine | null) => {
  carryOver(created, dead)
  if (dead !== null) created.setModSlots([...dead.getModSlots()])
}

const fitBackingStore = (canvas: HTMLCanvasElement, leastWidth: number) => {
  const scale = Math.max(
    Math.min(window.devicePixelRatio, 2),
    leastWidth / Math.max(1, canvas.clientWidth),
  )
  const w = Math.max(1, Math.round(canvas.clientWidth * scale))
  const h = Math.max(1, Math.round(canvas.clientHeight * scale))
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
}

const log = (m: string) => {
  trace.add('lifecycle', m)
  trace.flush(true)
}

// Records when the page is hidden and shown, and reloads a page restored from the
// back/forward cache, which let go of its GPU on the way in.
export const watchPageLife = (reload = () => location.reload()) => {
  const events = new AbortController()
  const { signal } = events
  document.addEventListener(
    'visibilitychange',
    () => log(`visibility -> ${document.visibilityState}`),
    { signal },
  )
  window.addEventListener(
    'pagehide',
    e => log(`pagehide (persisted=${e.persisted})`),
    { signal },
  )
  window.addEventListener(
    'pageshow',
    e => {
      log(`pageshow (persisted=${e.persisted})`)
      if (e.persisted) reload()
    },
    { signal },
  )
  return () => events.abort()
}

export function useLabEngine(canvasRef: RefObject<HTMLCanvasElement | null>) {
  const [engine, setEngine] = useState<Engine | null>(null)
  const [fatal, setFatal] = useState<EngineFatal | null>(null)
  const [rebuilding, setRebuilding] = useState<GpuFault | null>(null)
  const engineRef = useRef<Engine | null>(null)
  const pictureRef = useRef<Picture | null>(null)
  const leastWidth = useRef(0)
  const report = useReport()

  useEffect(() => watchPageLife(), [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas === null) return undefined
    const fit = () => fitBackingStore(canvas, leastWidth.current)
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(canvas)
    const stop = superviseEngine(canvas, {
      adopt: (created, dead) => {
        handOver(created, dead)
        show(created, pictureRef.current, report)
        created.settleFreeze()
        engineRef.current = created
        window.vf = created
        created.onGpuError = m => report('gpu', m, false)
        setEngine(created)
      },
      onRebuilding: setRebuilding,
      onFatal: setFatal,
      report,
    })
    return () => {
      ro.disconnect()
      stop()
      if (window.vf === engineRef.current) window.vf = undefined
      engineRef.current = null
    }
  }, [canvasRef, report])

  const showPicture = (picture: Picture) => {
    pictureRef.current = picture
    watchPicture(picture)
    if (engineRef.current !== null) {
      engineRef.current.retakeFreeze()
      show(engineRef.current, picture, report)
    }
  }

  // Draws the picture at least this many pixels wide however small it is shown,
  // from the next frame on. A clip is filmed at the size the picture is drawn.
  const drawAtLeast = (width: number) => {
    leastWidth.current = width
    if (canvasRef.current !== null) fitBackingStore(canvasRef.current, width)
  }

  return { engine, fatal, rebuilding, showPicture, drawAtLeast }
}
