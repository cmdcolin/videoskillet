import { useEffect, useRef, useState } from 'react'

import { DEFAULT_CONTROLS } from '../core/controls'
import { superviseEngine } from '../core/gpu/engineSupervisor'
import { smpteBars, sweep } from '../sources/pattern'
import { backingStoreSize } from '../ui/canvasSize'
import { SLIDER_BY_KEY } from '../ui/controls'
import { reportError } from '../ui/errorLog'
import { putPicture } from '../ui/putPicture'
import { captioned, chyronText } from './chyron'
import { sliceOf } from './scene'
import { sounded } from './sound'
import { SLICE } from './tape'
import { steered } from './tilt'

import type { Controls, ModSlot } from '../core/controls'
import type { GpuFault } from '../core/gpu/engineSupervisor'
import type { Engine } from '../core/gpu/pipeline'
import type { FrozenKind } from '../core/gpu/renderloop'
import type { Fatal } from '../ui/FatalScreen'
import type { Pattern } from './patterns'
import type { Camera, Layout } from './tape'
import type { Tilt } from './tilt'
import type { RefObject } from 'react'

const NOISE: Record<Exclude<Pattern, 'bars' | 'sweep'>, number> = {
  'tv static': 1,
  'vhs static': 2,
  synth: 3,
}

// What the picture is made of: the camera or a clip on A, a pattern there
// instead, or bars before there is either; a second picture or a pattern on B
// when there is one; and the look over them. `still` is one frame of the video,
// held on A in its place.
export interface Shown {
  video: HTMLVideoElement | null
  still: ImageBitmap | null
  pattern: Pattern | null
  mirror: boolean
  second: HTMLVideoElement | OffscreenCanvas | Pattern | null
  // The zoom past what the camera's own lens reached, applied to A.
  zoom: number
  // Whether a tall picture stands the set on its side rather than taking an
  // upright slice of it.
  sideways: boolean
}
export interface Board {
  controls: Controls
  mod: ModSlot[]
}

const tall = (video: HTMLVideoElement | null) =>
  video !== null && video.videoHeight > video.videoWidth

// A phone held upright hands over a tall picture. Cover-fitting it into a 4:3
// raster would cut away more than half its height, so the canvas shows an
// upright slice of the glass with the picture fitted into it, and the scan
// stays horizontal. Stood on its side instead, the set shows all of its glass,
// the way an arcade cabinet mounts its tube, and the scan runs down the
// picture.
export const layoutOf = (shown: Shown): Layout =>
  !tall(shown.video) ? 'whole' : shown.sideways ? 'turned' : 'slice'

// The set's switches over the board.
interface Switches {
  sound: boolean
  captions: boolean
}

const sliceShown = (shown: Shown) => sliceOf(layoutOf(shown))

const switched = (c: Controls, on: Switches, shown: Shown): Controls => {
  const loud = on.sound ? sounded(c) : c
  return on.captions ? captioned(loud, sliceShown(shown)) : loud
}

const lay = (engine: Engine, layout: Layout) => {
  engine.setTubeTurned(layout === 'turned')
  engine.setViewSlice(layout === 'slice' ? SLICE : 1)
}

// Hands an engine the whole picture. The boot and the rebuild both go through
// here, so an engine replacing a lost one comes up on the same camera and look.
// A <video> belongs to the browser and plays straight through a device loss, so
// it only needs attaching again; the bars lived in a texture and are re-issued.
function dress(
  engine: Engine,
  shown: Shown,
  board: Board,
  on: Switches,
  words: string,
) {
  engine.applyControls(switched(board.controls, on, shown))
  engine.setModSlots(board.mod)
  engine.setCaption(chyronText(words, sliceShown(shown)))
  putB(engine, shown.second)
  engine.setSourceMirror(shown.mirror)
  lay(engine, layoutOf(shown))
  engine.setSourceZoom(shown.zoom)
  if (shown.pattern !== null) putA(engine, shown.pattern)
  else if (shown.still !== null) putStill(engine, shown.still)
  else if (shown.video === null) onA(engine, smpteBars())
  else engine.setVideoSource(shown.video)
}

type Still = OffscreenCanvas | ImageBitmap

const TV_STATIC = 1

const onA = (engine: Engine, still: Still, aspect?: number) =>
  putPicture(
    () => engine.setImageSource(still, aspect),
    () => engine.setImageSource(smpteBars()),
    () => engine.setNoiseSource(TV_STATIC),
  )

const onB = (engine: Engine, still: Still) =>
  putPicture(
    () => engine.setImageSourceB(still),
    () => engine.setImageSourceB(smpteBars()),
    () => engine.setNoiseSourceB(TV_STATIC),
  )

// A pattern lives in a texture or in the shader, so a rebuilt engine is handed
// it again the same way.
function putA(engine: Engine, pattern: Pattern) {
  if (pattern === 'bars') onA(engine, smpteBars())
  else if (pattern === 'sweep') onA(engine, sweep())
  else engine.setNoiseSource(NOISE[pattern])
}

const putStill = (engine: Engine, still: ImageBitmap) =>
  onA(engine, still, still.width / still.height)

function putB(engine: Engine, second: Shown['second']) {
  if (second === null || second instanceof HTMLVideoElement)
    engine.setVideoSourceB(second)
  else if (second instanceof OffscreenCanvas) onB(engine, second)
  else if (second === 'bars') onB(engine, smpteBars())
  else if (second === 'sweep') onB(engine, sweep())
  else engine.setNoiseSourceB(NOISE[second])
  engine.setSourceBEnabled(second !== null)
}

// The camera page's engine runs one canvas, a camera on A and a second picture
// on B. `superviseEngine` boots it and replaces it in place, as it does for
// `useEngine`. It leaves out the instrument's links and its cue points.
// `sideways` is where the set stands to begin with, and `onLayout` hears each
// change of layout once it has reached the engine.
export function useCamEngine(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  opts: {
    sideways: boolean
    firstBoard: () => Board
    firstB: Pattern | null
    onLayout: (layout: Layout) => void
  },
) {
  const engineRef = useRef<Engine | null>(null)
  const [engine, setEngine] = useState<Engine | null>(null)
  const [fatal, setFatal] = useState<Fatal | null>(null)
  const [rebuilding, setRebuilding] = useState<GpuFault | null>(null)
  const [frozen, setFrozen] = useState<FrozenKind | null>(null)
  const [layout, setLayout] = useState<Layout>('whole')
  const shown = useRef<Shown>({
    video: null,
    still: null,
    pattern: null,
    mirror: false,
    second: opts.firstB,
    zoom: 1,
    sideways: opts.sideways,
  })
  const laid = useRef<Layout>('whole')
  const held = useRef(false)
  const holds = useRef(0)
  const [watched] = useState(() => new WeakSet<HTMLVideoElement>())
  const [first] = useState(opts.firstBoard)
  const board = useRef<Board>(first)
  const comparing = useRef(false)
  const switches = useRef<Switches>({ sound: false, captions: false })
  const words = useRef('')
  const onSet = (c: Controls) => switched(c, switches.current, shown.current)

  const relay = () => {
    const next = layoutOf(shown.current)
    if (next === laid.current) return
    laid.current = next
    setLayout(next)
    if (engineRef.current !== null) {
      lay(engineRef.current, next)
      engineRef.current.setCaption(chyronText(words.current, sliceOf(next)))
    }
    opts.onLayout(next)
  }
  // A held still is grabbed again whenever the camera's frame changes, so it
  // stays lined up with the camera on B.
  const grabAgain = () => {
    if (held.current) void holdA(true)
  }
  const turn = (video: HTMLVideoElement) => {
    if (shown.current.video !== video) return
    relay()
    grabAgain()
  }

  const standSideways = (sideways: boolean) => {
    shown.current = { ...shown.current, sideways }
    relay()
  }

  const letGo = () => {
    shown.current.still?.close()
    shown.current = { ...shown.current, still: null }
  }

  // A phone turned in the hand keeps the same camera and hands over frames the
  // other way up, which the <video> announces as a resize.
  const showVideo = (video: HTMLVideoElement, mirror: boolean) => {
    letGo()
    shown.current = { ...shown.current, video, pattern: null, mirror }
    engineRef.current?.setSourceMirror(mirror)
    engineRef.current?.setVideoSource(video)
    turn(video)
    if (!watched.has(video)) {
      watched.add(video)
      video.addEventListener('resize', () => turn(video))
    }
  }

  const showPattern = (pattern: Pattern) => {
    letGo()
    shown.current = { ...shown.current, video: null, pattern, mirror: false }
    if (engineRef.current !== null) {
      engineRef.current.setSourceMirror(false)
      putA(engineRef.current, pattern)
    }
    relay()
  }

  const showSecond = (second: Shown['second']) => {
    shown.current = { ...shown.current, second }
    if (engineRef.current !== null) putB(engineRef.current, second)
  }

  // A picture on B drawn by hand, uploaded again for each frame drawn.
  const paintSecond = (canvas: OffscreenCanvas) => {
    if (shown.current.second === canvas && engineRef.current !== null)
      onB(engineRef.current, canvas)
  }

  // Holds the frame the video on A is showing now, or plays the video again. A
  // still stays up until the next one is grabbed. A video with no frame yet
  // plays until its first frame arrives, and a video put on A while held is
  // held in turn.
  const holdA = async (on: boolean) => {
    held.current = on
    const mine = ++holds.current
    const { video, still: was } = shown.current
    if (video === null) return
    if (!on) {
      letGo()
      if (was !== null) engineRef.current?.setVideoSource(video)
      return
    }
    let still: ImageBitmap
    try {
      still = await createImageBitmap(video)
    } catch {
      return
    }
    if (mine !== holds.current || shown.current.video !== video) {
      still.close()
      return
    }
    letGo()
    shown.current = { ...shown.current, still }
    if (engineRef.current !== null) putStill(engineRef.current, still)
  }

  const zoomA = (zoom: number) => {
    shown.current = { ...shown.current, zoom }
    engineRef.current?.setSourceZoom(zoom)
  }

  const layoutNow = () => layoutOf(shown.current)

  // The camera as it is on A, for recording a tape of it.
  const camera = (): Camera | null => {
    const { video, mirror, zoom } = shown.current
    return video === null ? null : { video, mirror, crop: zoom }
  }

  const showBoard = (next: Board) => {
    board.current = next
    engineRef.current?.applyControls(onSet(next.controls))
    engineRef.current?.setModSlots(next.mod)
  }

  // The look's own board with the hand's steer on top, so a new look or a
  // level phone lands the board as tuned.
  const steer = (t: Tilt) => {
    if (comparing.current) return
    engineRef.current?.applyControls(
      steered(board.current.controls, t, layoutNow() === 'turned'),
    )
  }

  // The room's sound through the microphone, onto the set's supply. Rejects
  // when the phone refuses the microphone or the set has not started.
  // `onEnded` hears the microphone stop by itself, as it does for a call.
  const hear = async (on: boolean, onEnded?: () => void) => {
    const audio = engineRef.current?.audioState
    if (audio === undefined) {
      if (on) throw new Error('the set is still starting')
      return
    }
    if (on) {
      await audio.enableMic(null, () => {
        switches.current = { ...switches.current, sound: false }
        engineRef.current?.applyControls(onSet(board.current.controls))
        onEnded?.()
      })
    } else audio.disconnect()
    switches.current = { ...switches.current, sound: on }
    engineRef.current?.applyControls(onSet(board.current.controls))
  }

  // Captions key what `say` was last handed into the picture. Turned off,
  // they clear the words too.
  const caption = (on: boolean) => {
    switches.current = { ...switches.current, captions: on }
    if (!on) say('')
    engineRef.current?.applyControls(onSet(board.current.controls))
  }

  const say = (text: string) => {
    words.current = text
    engineRef.current?.setCaption(chyronText(text, sliceShown(shown.current)))
  }

  // Hold to see the camera clean, the way a photo app shows the original.
  const compare = (on: boolean) => {
    comparing.current = on
    engineRef.current?.preview(on ? { ...DEFAULT_CONTROLS } : null)
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas === null) return undefined
    const size = () => {
      const [w, h] = backingStoreSize(
        canvas.clientWidth,
        canvas.clientHeight,
        window.devicePixelRatio,
        1,
      )
      // Assigning the same size still reconfigures the swapchain.
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
    }
    size()
    const ro = new ResizeObserver(size)
    ro.observe(canvas)

    const unsupervise = superviseEngine(canvas, {
      // The page has no link to wait on, so the frame store holds for a
      // loop-bus or freeze fill once the sources have been quiet a second.
      adopt: created => {
        dress(
          created,
          shown.current,
          board.current,
          switches.current,
          words.current,
        )
        created.settleFreeze()
        engineRef.current = created
        setEngine(created)
        window.vf = created
        created.onGpuError = m => {
          console.warn(`gpu: ${m}`)
          reportError('gpu', m, false)
        }
      },
      onRebuilding: setRebuilding,
      onFrozen: setFrozen,
      onFatal: setFatal,
      report: reportError,
      ranges: SLIDER_BY_KEY,
    })

    return () => {
      ro.disconnect()
      unsupervise()
      engineRef.current = null
      shown.current.still?.close()
      shown.current = { ...shown.current, still: null }
    }
  }, [canvasRef])

  const engineNow = () => engineRef.current

  return {
    engine,
    engineNow,
    fatal,
    rebuilding,
    frozen,
    layout,
    showVideo,
    showPattern,
    showSecond,
    paintSecond,
    holdA,
    grabAgain,
    zoomA,
    layoutNow,
    standSideways,
    camera,
    showBoard,
    hear,
    resumeSound: () => engineRef.current?.audioState.resume(),
    caption,
    say,
    steer,
    compare,
  }
}
