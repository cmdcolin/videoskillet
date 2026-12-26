import { useCallback, useEffect, useRef, useState } from 'react'

import { DEFAULT_CONTROLS } from '../core/controls'
import {
  gpuAtRisk,
  gpuBuilds,
  gpuReleases,
  outOfGpuBudget,
} from '../core/gpu/context'
import { carryOver, superviseEngine } from '../core/gpu/engineSupervisor'
import { debugLog, pageSearch } from '../core/gpu/env'
import { MAX_SRC_EDGE } from '../core/gpu/sources'
import { reportPreviousTrace, trace } from '../core/gpu/trace'
import { publicUrl } from '../publicUrl'
import { clipUrl, isClipId } from '../sources/clips'
import { clipLabel } from '../sources/clipUrl'
import { HOME_SOURCE } from '../sources/modes'
import { smpteBars, sweep } from '../sources/pattern'
import {
  MODE_ORIGIN,
  isPoolMode,
  poolCaption,
  releasePick,
  resolvePool,
  rollPool,
} from '../sources/pools'
import { TELETYPE_DEFAULT } from '../sources/teletype'
import { WHOLE_CLIP, fetchClipUrl, watchClipUrl } from '../sources/ytdlp'
import { backingStoreSize } from './canvasSize'
import { CAPTION_SEED, wantsWords } from './captionSeed'
import { openClipById } from './clipLibrary'
import { SLIDER_BY_KEY } from './controls'
import {
  cueEntry,
  cueLooping,
  cueRegion,
  dropLoop,
  insideCue,
  moveCueEdge,
  wrapCostMs,
  tapCue,
} from './cue'
import { reportError } from './errorLog'
import {
  clearStash,
  readStash,
  reopensOnLoad,
  stashClip,
  stashFile,
} from './fileStash'
import { formatBytes, reason } from './format'
import { openPullFromUrl } from './framePull'
import { canPickHandle, pickHandle } from './fsAccess'
import { randomPresetMix, rollControls } from './presets'
import { putPicture } from './putPicture'
import { snowPlan } from './snow'
import { usePersistedFlag } from './storage'
import { printCard } from './teletypeSlot'
import {
  DRY_DEFAULT,
  REVERB_DEFAULT,
  SPEED_DEFAULT,
  VAPORWAVE_DRY,
  VAPORWAVE_SPEED,
  parseSessionParams,
  urlName,
} from './urlParams'
import { feedShowing, useFeeds } from './useFeeds'
import { isPrompt, useSourcePrompt } from './useSourcePrompt'
import {
  armHead,
  dropHead,
  playStream,
  playUrl,
  promoteHead,
  stopSlot,
  stopTyping,
} from './videoSlot'

import type { Controls, FrameStats } from '../core/controls'
import type { EngineApi } from '../core/gpu/engineapi'
import type { GpuFault } from '../core/gpu/engineSupervisor'
import type { Engine } from '../core/gpu/pipeline'
import type { FrozenKind } from '../core/gpu/renderloop'
import type { Store } from '../core/listeners'
import type { Rand } from '../core/rng'
import type { SharedMode, SourceBMode, SourceMode } from '../sources/modes'
import type {
  OnProgress,
  PoolMode,
  PoolPick,
  PoolRef,
  RollAim,
} from '../sources/pools'
import type { TeletypeCard } from '../sources/teletype'
import type { Cue, CueEdge } from './cue'
import type { Fatal } from './FatalScreen'
import type { FeedItem, ListMode } from './feed'
import type { StashSlot, Stashed } from './fileStash'
import type { PickedFileHandle } from './fsAccess'
import type { SlotView } from './slotView'
import type { SessionParams } from './urlParams'
import type { SlotKind, VideoSlot } from './videoSlot'
import type { RefObject } from 'react'

// Capped to the same long edge the engine's texture is, and for the same
// reason — past it the raster cannot show the detail. Doing it here too keeps
// the *decode* cheap, which happens before the engine ever sees the bitmap, so
// a phone photo never lands as a ~200 MB one.
const decodeImage = (src: Blob | File): Promise<ImageBitmap> =>
  createImageBitmap(src).then(bmp => {
    const s = Math.min(1, MAX_SRC_EDGE / Math.max(bmp.width, bmp.height))
    return s === 1
      ? bmp
      : createImageBitmap(bmp, {
          resizeWidth: Math.round(bmp.width * s),
          resizeQuality: 'high',
        }).then(small => {
          bmp.close()
          return small
        })
  })

// The one photograph the app ships with, offered as a source in its own right:
// the patterns show what a mechanism does to a known signal, a real picture
// shows what the look does to a face-sized subject — and it needs no file pick.
const CAT_URL = publicUrl('sample.jpg')
const PORTRAIT_URL = publicUrl('presetthumbs/source.jpg')

// Load an image source from a URL, for the ?iurl / ?iurlb query params and the
// bundled cat.
const loadImage = (url: string): Promise<ImageBitmap> =>
  fetch(url)
    .then(r => r.blob())
    .then(decodeImage)

// Backing out of a browser permission surface — the screen picker's Cancel, a
// dismissed camera prompt. The user made a choice and it was "no", so there is
// nothing to report; a real failure (no such device, blocked by policy) still
// carries a different name and reaches the banner.
const isAbort = (e: unknown): boolean =>
  e instanceof DOMException &&
  (e.name === 'AbortError' || e.name === 'NotAllowedError')

declare global {
  interface Window {
    vf?: Engine
  }
}

// What a slot was last handed, so a rebuilt engine can be given the same picture
// back. Only three things ever reach a slot, and they come back differently
// after a lost device: a live <video> is the browser's rather than the device's
// and kept playing right through the loss, so it needs re-attaching and nothing
// else; a still and a noise field were held in a texture that went away with the
// device, so they have to be re-issued. The still is kept by reference — an
// ImageBitmap or the teletype's own canvas, neither of which the GPU owns.
type SlotSource =
  | { kind: 'none' }
  | { kind: 'video' }
  | { kind: 'still'; source: OffscreenCanvas | ImageBitmap; aspect?: number }
  | { kind: 'noise'; noise: number }

// Where a slot's playhead is, for its seek bar. A zero duration is the "no
// timeline here" reading, and every slot that isn't a loaded clip gives it: an
// empty slot, a still, a noise field, and a live stream — whose element reports
// a duration of Infinity or NaN and cannot be seeked at all. The bar renders on
// a non-zero duration alone, so that one number is the whole gate.
interface Playhead {
  duration: number
  // Whether the element is stopped. Read off the element beside the position
  // rather than mirrored from the button that stopped it, because the element
  // is what decides: a blocked `play()` leaves a deck the panel would otherwise
  // draw as rolling, and this poll is what corrects it a tenth of a second
  // later.
  paused: boolean
}
const NO_CLIP: Playhead = { duration: 0, paused: true }

const hasTimeline = (el: HTMLVideoElement | null): el is HTMLVideoElement =>
  el !== null && Number.isFinite(el.duration) && el.duration !== 0

const readPlayhead = (el: HTMLVideoElement | null): Playhead =>
  hasTimeline(el) ? { duration: el.duration, paused: el.paused } : NO_CLIP

// The position is read by the seek bar itself every frame (ui/Scrub.tsx), so it
// stays out of state and a playing clip does not re-render the app.
const readTime = (el: HTMLVideoElement | null) =>
  hasTimeline(el) ? el.currentTime : 0

const samePlayhead = (a: Playhead, b: Playhead): boolean =>
  a.duration === b.duration && a.paused === b.paused

const SOUND_OUT_KEY = 'videoskillet_sound_out'

// Hand a slot's picture to a freshly-built engine. The element check comes first
// and on purpose: a clip, a webcam, a screen share and a YouTube blob all survive
// a lost device untouched — the <video> is the browser's — so the whole recovery
// for them is one setter. Only a still or a noise field has to be re-issued, and
// re-issuing goes back through the slot's own setters, so the record stays true.
export const restoreSlot = (slot: VideoSlot, last: SlotSource): void => {
  const el = slot.ref.current
  if (el !== null) slot.attach(el)
  else if (last.kind === 'still') slot.setImage(last.source, last.aspect)
  else if (last.kind === 'noise') slot.setNoise(last.noise)
}

// Print a card on a slot. A patch, not a whole card, because the two ways in
// speak to different halves of it: the dialog sets the text and the crawl
// together, the row under the picker only ever retypes the words.
//
// `live` is an edit to a card already on screen — a keystroke, a painted block.
// It skips the reveal, and it leaves an empty card empty: the fallback to the
// stock words is there so that *arriving* at this source always shows
// something, but applied to an edit it would refill the box the moment someone
// cleared it, and there would be no way to start over.
const printOn = (
  slot: VideoSlot,
  patch: Partial<TeletypeCard>,
  live = false,
) => {
  const card = { ...slot.card(), ...patch }
  slot.setCard(!live && card.text.trim() === '' ? TELETYPE_DEFAULT : card)
  printCard(slot, slot.card(), !live)
}

// The frame rate as a `Store`, so the readout subscribes to it alone. Named
// here because this is what builds it — a value that moves on its own clock
// belongs to whichever component draws it, not to the app.
export type StatsStore = Store<FrameStats>

// useSyncExternalStore's pair for the window before an engine exists. The empty
// reading is a module constant because a snapshot getter must return the same
// reference every call — build the object inside the getter and React sees a new
// value on every read and re-renders forever.
const NO_STATS: FrameStats = { fps: 0, lock: 1 }
export const subscribeNever = () => () => {}
const getNoStats = (): FrameStats => NO_STATS

// Keep what lets a slot reopen its file after a reload (fileStash.ts). Never a
// banner: the source is loaded and playing either way, and all that is lost is
// getting it back next session.
//
// Out here rather than inside the hook because it closes over nothing — the
// slot it acts on is an argument, which is what `dropFile` beside it cannot say.
const keepFile = (
  key: StashSlot,
  file: File,
  handle: PickedFileHandle | undefined,
) => {
  stashFile(key, file, handle).then(
    kept => {
      if (!kept) debugLog('DEBUG stash skipped, too large', file.name)
    },
    (e: unknown) => debugLog('DEBUG stash failed', reason(e)),
  )
}

// The caption while an archive.org clip is coming down, which is the one wait
// in this app that has no picture behind it — up to twenty seconds of it, and
// it used to read `rolling…` throughout. Written as the slot's name because
// that line is already the only thing on screen about this pick.
//
// The size is in it from the first call, before a byte is asked for: the
// metadata read that chose the rendition knows how big it is, so the wait can
// announce its own length rather than reveal it. `total` is 0 only when
// nothing upstream would say, and then bytes-so-far still beats an ellipsis.
// Three readings, because the first call is the announcement and has no
// progress to report yet: the size alone, then bytes against it, and just bytes
// where the transfer would not say how many there are in total.
//
// Shared with the yt-dlp download below, which waits the same way for the same
// reason — the whole file before a frame — and so should read the same way.
const fetchingBytes = (loaded: number, total: number): string =>
  loaded === 0 && total > 0
    ? formatBytes(total)
    : total === 0
      ? formatBytes(loaded)
      : `${formatBytes(loaded)} of ${formatBytes(total)}`

const downloading =
  (slot: VideoSlot, fresh: () => boolean): OnProgress =>
  (loaded, total) => {
    if (!fresh()) return
    slot.setName(`fetching… ${fetchingBytes(loaded, total)}`)
  }

// One deck's half of a paired `{a, b}` state, written without disturbing the
// other's. An updater rather than a value, and that is the whole point of it
// existing: the boot path sets both decks in one synchronous body (`?src=` then
// `?srcb=`), where two direct-object updates would each read the same
// render-time record and the second would silently drop the first — a two-source
// link booting with A's source lost. Nothing catches that; `tsc` least of all.
// So the shape that reads the previous record is the only one on offer here, and
// every paired write in this file goes through it.
//
// Not usable for the source *modes*, which are the one pair whose two halves
// have genuinely different types (only B can be 'none' — see slotView.ts). Those
// are written out long-hand, in the same functional form.
const onDeck =
  <T>(key: StashSlot, value: T) =>
  (rec: { a: T; b: T }): { a: T; b: T } =>
    key === 'a' ? { ...rec, a: value } : { ...rec, b: value }

// Owns the singleton Engine (a GPUDevice + rAF loop), its lifecycle, and every
// video/image source path (patterns, files, webcam/USB capture, source B).
// The function is async, so a browser without `getDisplayMedia` rejects into
// the share's error path. It still calls `getDisplayMedia` synchronously,
// inside the click that the browser's picker needs.
const shareScreen = async () =>
  navigator.mediaDevices.getDisplayMedia({ video: true })

export function useEngine(args: { rand: Rand }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<EngineApi | null>(null)
  // These stay flat `…A`/`…B` pairs, and it is the one place in this file where
  // that is the right answer rather than the one `onDeck` below argues against.
  // Gathering them into a `{a: {video, typer, next, head}, b: {…}}` record and
  // indexing with the deck letter — which is what every piece of paired *state*
  // here does — costs `useEngine` its memoization outright:
  //
  //     React Compiler could not optimize 1:
  //       src/ui/useEngine.ts   This value cannot be modified
  //
  // A record whose fields are refs is a value the compiler will not reason
  // about, and the bail-out is silent — measured with `pnpm compiler`, which is
  // the only thing that reports it. oxlint says so too, in its own way: the
  // playhead poll below loses `videoRef`'s stability and grows an
  // `exhaustive-deps` warning for `deck.a.video`. `App` builds ~200 control rows
  // off this hook, so the cost is all of them reconciling on writes that touched
  // none of them, which is far more than eight ternaries are worth. `makeSlot`
  // takes the letter alone for the same reason.
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const videoBRef = useRef<HTMLVideoElement | null>(null)
  // The teletype reveal each slot may have in flight, retired by stopSlot.
  const typerARef = useRef<{ stop: () => void } | null>(null)
  const typerBRef = useRef<{ stop: () => void } | null>(null)
  // The second read head on the clip each slot is playing, parked at
  // a running loop's in-point.
  const headARef = useRef<HTMLVideoElement | null>(null)
  const headBRef = useRef<HTMLVideoElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const fileInputBRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [fatal, setFatal] = useState<Fatal | null>(null)
  // The browser stopped painting the tab. Not fatal — it clears itself the
  // moment rAF is delivered again — so it rides over the stage as a banner.
  const [frozen, setFrozen] = useState<FrozenKind | null>(null)
  // A device is being replaced, and why. Also a banner rather than a screen: the
  // whole point of the rebuild is that the session survives it, and the picture
  // is back within a second — but the gap has to say what it is, or it reads as
  // exactly the freeze this all exists to avoid. The cause rides along because
  // the two look identical from the stage and want different words: one device
  // announced that it was going away, the other just stopped answering.
  const [rebuilding, setRebuilding] = useState<GpuFault | null>(null)
  // How many WebGPU devices this *page* has created, how many this *tab* has
  // destroyed, and whether either makes the session worth warning about — mirrored
  // into React for one reason: the console warning that used to be the only word on
  // it arrives in the one place nobody is looking, and by the time the picture
  // stops the DOM is not being painted either. Said on the stage while the stage
  // still works, the tab is one click from a fresh one.
  //
  // `builds` and not the tab's creation total, which is what this used to carry.
  // The tab total counts reloads, a reload leaves its device behind with its
  // document, and the banner consequently opened on anyone who refreshed three
  // times to tell them their working tab kept rebuilding its engine.
  const [budget, setBudget] = useState(() => ({
    builds: gpuBuilds(),
    releases: gpuReleases(),
    atRisk: gpuAtRisk(),
  }))

  // The stage banner rides on the canvas, so it is invisible in the worst
  // version of this — a document the browser has stopped painting entirely,
  // where nothing the DOM says reaches the screen. The tab title is browser
  // chrome, drawn by the parent process, so it still gets through.
  // And it is the only surface that can carry the *verdict*, which is why the
  // two kinds get different words rather than one pause glyph. A stall clears
  // itself; a cold tab never will, and the action it needs — a new tab — is the
  // opposite of the reload anyone reaches for first. Kept short because a tab
  // title is truncated to a few characters wide.
  useEffect(() => {
    const original = document.title
    if (frozen === 'cold') {
      document.title = `⛔ new tab needed — ${original}`
    } else if (frozen === 'stalled') {
      document.title = `⏸ frozen — ${original}`
    }
    return () => {
      document.title = original
    }
  }, [frozen])
  const [engine, setEngine] = useState<EngineApi | null>(null)
  // The frame rate, as the engine's own store rather than state here. It used to
  // be `useState` fed from `onStats`, which meant the whole panel reconciled four
  // times a second — so it was wired only while the readout was open, and the
  // readout then perturbed the frame rate it was there to report. A store costs
  // nothing while nothing is subscribed, so there is no longer anything to gate
  // and no `wantStats` to pass in.
  const statsStore: StatsStore = {
    subscribe: engine === null ? subscribeNever : engine.subscribeStats,
    get: engine === null ? getNoStats : engine.getStats,
  }
  // Which picker entry each deck is on. One record rather than a state each, for
  // the reason `speed`, `transport` and `cue` below already are: a flat
  // `…A`/`…B` pair is two chances to write the wrong letter at every site that
  // touches it, and the mistake typechecks and draws a plausible panel
  // (slotView.ts). Written through the functional form only — see `onDeck`.
  //
  // Typed as one record with two *different* modes rather than
  // `Record<StashSlot, …>`: only B can be 'none', and a shared union would let A
  // be given it — which is precisely the mistake the pairing exists to stop the
  // compiler from allowing.
  const [sourceMode, setSourceMode] = useState<{
    a: SourceMode
    b: SourceBMode
  }>(HOME_SOURCE)
  // Picked/loaded filename, shown while the source is 'file'; '' otherwise.
  const [sourceName, setSourceName] = useState({ a: '', b: '' })
  // Last session's file, remembered as a disk handle whose read permission the
  // reload dropped: it cannot be reopened without a gesture, so the slot holds
  // it here and the panel offers the click (see fileStash.ts).
  const [pending, setPending] = useState<{
    a: Stashed | null
    b: Stashed | null
  }>({ a: null, b: null })
  // The five picker entries that ask a question before they change anything —
  // the shelf, the browser, the YouTube box, the teletype card and the webcam
  // permission — as one state (useSourcePrompt.ts). Backing out of any of them
  // leaves the deck as it was; answering one closes it, from `beginLoad` below,
  // so no source path has to remember to.
  //
  // The teletype card each slot last showed is separate state further down: the
  // dialog reopens on what is on screen, the caption says what the card reads,
  // and the card survives a shared link.
  const prompt = useSourcePrompt()
  // What each slot has off one of the pools — Commons or archive.org. State
  // because the ★ and the credit link under the picker render from it; mirrored
  // into a ref below because every path that writes it is an async reply, where
  // closed-over state is a snapshot.
  //
  // One pair rather than the two pairs this was. The Commons and archive.org
  // halves were separate types (slotView.ts says why they no longer are), and
  // the cost showed up here as six state slots, two setters and two clears for
  // one fact about a deck.
  const [pick, setPickState] = useState<{
    a: PoolPick | null
    b: PoolPick | null
  }>({ a: null, b: null })
  const pickRef = useRef<{ a: PoolPick | null; b: PoolPick | null }>({
    a: null,
    b: null,
  })
  const [card, setCardState] = useState({
    a: TELETYPE_DEFAULT,
    b: TELETYPE_DEFAULT,
  })
  const cardRef = useRef({ a: TELETYPE_DEFAULT, b: TELETYPE_DEFAULT })
  // Vaporwave playback: per-slot rate (pitch drops with it) and how much of the
  // reverb tail is added to the clips. `live` tracks what kind of
  // <video> each slot currently holds — only a clip has a rate to change
  // (see SlotKind).
  // One record rather than a useState each, so the rate can be changed by key.
  const [speed, setSpeed] = useState({ a: SPEED_DEFAULT, b: SPEED_DEFAULT })
  // Whether the clips are routed is not state here: the audio picker holds that
  // answer now, and nothing this hook renders asks. The mirror below is what the
  // re-routing on a source change reads, and it is a ref for the same reason the
  // rest of the vapor config is.
  // What the caption encoder is sending on line 21. Held here rather than in
  // Controls because it is words, not a quantity — a preset or a random nudge
  // has nothing to say about it.
  const [caption, setCaption] = useState('')
  const [reverb, setReverb] = useState(REVERB_DEFAULT)
  const [dry, setDry] = useState(DRY_DEFAULT)
  // Whether the set is allowed to buzz out loud. Persisted, and off until it is
  // asked for: `buzzLevel` and `rfMistuneMHz` are controls, so a preset, a
  // shared link or a random roll can raise them, and every one of those is a
  // gesture about the picture rather than a request for noise.
  const [soundOut, setSoundOutState] = usePersistedFlag(SOUND_OUT_KEY)
  const [live, setLiveState] = useState<{ a: SlotKind; b: SlotKind }>({
    a: 'none',
    b: 'none',
  })
  // The loaded YouTube URL per slot, kept so the source round-trips through the
  // query string (a refresh or shared link restores the clip).
  const [ytUrl, setYtUrlState] = useState({ a: '', b: '' })
  // The address each slot was handed by hand, while it is on `url`. Kept for the
  // same reason and read back the same way — except that this one needs no
  // bridge and no download on the far end, since what the link carries is the
  // file's own public address.
  const [srcUrl, setSrcUrl] = useState({ a: '', b: '' })
  // The still each slot is showing by address rather than by file — a `?iurl`
  // the link arrived on, or a photo rolled off Commons, which is the same thing:
  // a public url the reader's own <img> can fetch. State rather than a reading
  // off the mode, because the mode lags the picture by however long the image
  // takes to decode and the address bar is rewritten in the meantime.
  const [imgUrl, setImgUrl] = useState({ a: '', b: '' })
  // Each slot's length and whether it is held, for the seek bars and the play
  // button. Polled, because a blocked `play()` changes nothing a listener would
  // hear in time. duration stays 0 until metadata lands and for anything
  // without a finite timeline, which is what keeps the bar off a webcam or a
  // screen share. The position itself is not here: see `readTime`.
  const [transport, setTransport] = useState({ a: NO_CLIP, b: NO_CLIP })
  // Each slot's cue point, and the loop hanging off it if there is one. Both a
  // ref and state, for the reason vaporRef below is: the rebuild-after-loss path
  // reads from a mount-time closure where state is the first render's snapshot,
  // and the tap handler needs the current value to decide which of the three
  // presses this is. The ref is the authority; the state exists to render from.
  //
  // Deliberately not controls. A cue is two timestamps into one particular clip,
  // so a preset that recalled them would be pointing at nothing, and mutate would
  // cheerfully scramble them mid-take (see ui/cue.ts).
  // What each slot's loop is spending on the jump back, in ms, or null before
  // there is a reading. Read off the pump in the playhead tick below rather than
  // pushed, because a wrap is not a React event and there can be several a second.
  const [stall, setStall] = useState<{
    a: number | null
    b: number | null
  }>({ a: null, b: null })
  const cueRef = useRef<{ a: Cue | null; b: Cue | null }>({ a: null, b: null })
  const [cue, setCueState] = useState<{ a: Cue | null; b: Cue | null }>({
    a: null,
    b: null,
  })
  // Each new element is stamped with the current playback config, but that
  // happens inside async fetch callbacks and the mount-time restore, where the
  // state it would close over is stale; this mirror always holds the latest.
  const vaporRef = useRef({
    speed: { a: SPEED_DEFAULT, b: SPEED_DEFAULT },
    playAudio: false,
    reverb: REVERB_DEFAULT,
    dry: DRY_DEFAULT,
  })
  // What each slot is showing, for the rebuild after a lost device. A ref rather
  // than state because nothing renders it and the rebuild path reads it from a
  // mount-time closure, where state is a snapshot of the first render.
  const lastSrc = useRef<{ a: SlotSource; b: SlotSource }>({
    a: { kind: 'none' },
    b: { kind: 'none' },
  })
  // The machine's cameras, shared: one list of what is plugged in, whoever is
  // asking. Which of them each deck is on is per-deck, because both decks can be
  // on a camera and they need not be the same one — a camera in A and a grabber
  // in B is the rig this exists for.
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([])
  const [webcamDeviceId, setWebcamDeviceId] = useState({ a: '', b: '' })
  const [renderScale, setRenderScale] = useState(1)
  const renderScaleRef = useRef(1)
  const [res, setRes] = useState('')
  // Which decode-stage tap is on the glass. The engine owns the value (it reads
  // `?dbg=` at construction), but two surfaces switch it and one draws a badge
  // for it, so React keeps a mirror the same way it does for the render scale.
  const [tap, setTap] = useState(0)

  // The arithmetic lives in canvasSize.ts, where it is testable; what is left
  // here is reading the element and writing back to it.
  const applyCanvasSize = () => {
    const canvas = canvasRef.current
    if (canvas) {
      const [bufW, bufH] = backingStoreSize(
        canvas.clientWidth,
        canvas.clientHeight,
        window.devicePixelRatio,
        renderScaleRef.current,
      )
      // Only on a real change: assigning canvas.width/height reallocates the
      // drawing buffer and reconfigures the WebGPU swapchain even when the value
      // written is the one already there. This runs from a ResizeObserver, so
      // unguarded it threw away a live swapchain on every panel toggle and
      // window drag — and churning one under the compositor is the likeliest way
      // to lose the surface for good.
      if (canvas.width !== bufW || canvas.height !== bufH) {
        canvas.width = bufW
        canvas.height = bufH
        trace.add('resize', `${bufW}x${bufH}`)
        setRes(`${bufW}×${bufH}`)
      }
    }
  }

  const setScale = (v: number) => {
    renderScaleRef.current = v
    setRenderScale(v)
    applyCanvasSize()
  }

  const changeTap = (v: number) => {
    engineRef.current?.setDbgView(v)
    setTap(v)
  }

  const changeCaption = useCallback((v: string) => {
    engineRef.current?.setCaption(v)
    setCaption(v)
  }, [])

  // A write that turns on the caption decoder or the chyron has nothing to show
  // until line 21 carries words, so it brings some when the caption is blank.
  // Still useCallback, and read off the engine, because every row's write goes
  // through it: a fresh identity would re-render the whole panel on each one.
  const bringWords = useCallback(
    (patch: Partial<Controls>) => {
      if (wantsWords(patch) && engineRef.current?.getCaption() === '')
        changeCaption(CAPTION_SEED)
    },
    [changeCaption],
  )

  // Adopt the live video slots into the audio graph (or none, muting them all,
  // when off) at whatever levels the mirror holds. Off the mirror rather than
  // the state above, because a caller that flips a setting and re-routes in the
  // same click would read the pre-click value out of state.
  const routeAudio = (on: boolean) => {
    const els: HTMLVideoElement[] = []
    for (const v of [videoRef.current, videoBRef.current]) {
      if (v !== null) {
        v.muted = !on
        if (on) els.push(v)
      }
    }
    engineRef.current?.audioState.routeMedia(els, vaporRef.current)
  }

  // `defaultPlaybackRate` as well as `playbackRate`, or loading the next src
  // resets the rate to 1 — which is the half of this that was easiest to lose
  // when it was written out twice.
  // The loop's second read head takes the rate too, and it has to: it was
  // configured at the rate that was set when the loop was marked, so a slider
  // moved during a loop would otherwise be undone by the next wrap — the picture
  // and its pitch snapping back for one lap, then again on the lap after.
  const changeSpeed = (key: StashSlot, rate: number) => {
    vaporRef.current.speed[key] = rate
    setSpeed(onDeck(key, rate))
    const onAir = (key === 'a' ? videoRef : videoBRef).current
    const head = (key === 'a' ? headARef : headBRef).current
    for (const v of [onAir, head]) {
      if (v !== null) {
        v.defaultPlaybackRate = rate
        v.playbackRate = rate
      }
    }
  }
  // Whether the clips' own sound tracks are the audio input: heard out loud and
  // analysed, both out of routeAudio above. Driven by the audio picker at the
  // head of the map's Sound branch, which is the one place that decides where
  // sound comes from. It used to be a
  // button of its own inside Vaporwave — two switches onto one wire, which the
  // panel could not then answer "is sound driving this" from, because either one
  // could be the reason and neither knew about the other.
  // The mirror is written before the call for the reason routeAudio gives: the
  // preset dials in levels and then asks the picker to switch this on within the
  // same click, and routeMedia writes both gains — off stale state it would undo
  // what changeReverb and changeDry had just set.
  const setVideoAudio = (on: boolean) => {
    vaporRef.current.playAudio = on
    routeAudio(on)
  }
  // The click is also the user gesture the AudioContext needs: nothing builds
  // one until the buzz has somewhere to go.
  const changeSoundOut = (on: boolean) => {
    setSoundOutState(on)
    engineRef.current?.setSoundOut(on)
  }
  const changeReverb = (mix: number) => {
    vaporRef.current.reverb = mix
    setReverb(mix)
    engineRef.current?.audioState.setReverbMix(mix)
  }
  const changeDry = (level: number) => {
    vaporRef.current.dry = level
    setDry(level)
    engineRef.current?.audioState.setDryLevel(level)
  }
  // The vaporwave preset: slow both slots, dial in reverb, and pull the direct
  // sound back so the clip is heard from inside the room rather than in front of
  // it. Switching the clip's audio on is the caller's job — that is the audio
  // picker's state now, and this hook has no way to move it.
  const applyVaporwave = () => {
    changeSpeed('a', VAPORWAVE_SPEED)
    changeSpeed('b', VAPORWAVE_SPEED)
    changeReverb(REVERB_DEFAULT)
    changeDry(VAPORWAVE_DRY)
  }

  // Follow both decks' length and held state while either slot holds a clip, at
  // 10 Hz. The tick writes state only when one of them actually changed, so a
  // playing clip costs no render.
  const clipA = live.a === 'clip'
  const clipB = live.b === 'clip'
  useEffect(() => {
    // A fresh gate is a fresh source: clear the old reading rather than let the
    // previous clip's bar sit there for the first tenth of a second.
    // oxlint-disable-next-line react/set-state-in-effect
    setTransport({ a: NO_CLIP, b: NO_CLIP })
    let id = 0
    if (clipA || clipB) {
      id = window.setInterval(() => {
        const a = readPlayhead(clipA ? videoRef.current : null)
        const b = readPlayhead(clipB ? videoBRef.current : null)
        setTransport(prev =>
          samePlayhead(prev.a, a) && samePlayhead(prev.b, b) ? prev : { a, b },
        )
        const h = engineRef.current?.loopHealth()
        const next = {
          a: h === undefined ? null : wrapCostMs(h.a),
          b: h === undefined ? null : wrapCostMs(h.b),
        }
        setStall(prev => (prev.a === next.a && prev.b === next.b ? prev : next))
      }, 100)
    }
    return () => clearInterval(id)
  }, [clipA, clipB])

  // Move a playhead. Held on the deck (`aPause`/`bPause`) the picture won't
  // follow until the deck rolls again — the pump is frozen — which is what
  // holding a deck means.
  const jump = (key: StashSlot, time: number) => {
    const v = (key === 'a' ? videoRef : videoBRef).current
    if (v !== null) v.currentTime = time
  }

  // Stop the clip on a deck where it stands, or roll it on again. The element's
  // own transport and nothing else: the cue, the loop and the position all
  // survive, and the bar above the button still seeks — which is what makes this
  // the pair to `jump` rather than to the deck's `pause` control, whose business
  // is the picture and not the tape (ui/Scrub.tsx › PlayRow).
  //
  // The readout is written here as well as polled, so the glyph turns under the
  // finger instead of waiting out the tick. It is a guess and the poll is the
  // authority: `play()` can be refused outright by an autoplay policy, and the
  // next tick puts the button back where the element actually is.
  const togglePlayOn = (key: StashSlot) => {
    const v = (key === 'a' ? videoRef : videoBRef).current
    if (v === null) return
    const paused = !v.paused
    if (paused) v.pause()
    else void v.play().catch(() => debugLog('DEBUG play refused'))
    setTransport(p => ({ ...p, [key]: { ...p[key], paused } }))
  }

  // What an empty deck is on. Written once because it is the same fact answered
  // from both ends — what eject leaves behind, and what makes the button
  // pointless because the deck is already there — and two spellings of it would
  // be a button that ejects a deck into the state it is already in.
  //
  // It is the app's existing answer to "the feed went", arrived at where a share
  // is ended from the browser's own bar. A shows snow, which is what a set with
  // nothing on its input shows and the clearest thing this app has to say; B
  // goes off outright, because B is optional by nature and summing static into
  // the composite would be a bigger change to the look than letting go of a
  // source asks for.
  const EMPTY_ON = { a: 'tv static', b: 'none' } as const

  // Take the source off a deck, whatever kind of source it is — a clip, a share,
  // a test pattern, a text card. **What is on the deck is not the question**;
  // the question is whether the deck is already empty, which is why this is a
  // mode test rather than the `live` test it started as. `live` says whether
  // there is an `<video>` element behind the picture, and gating on it made
  // eject appear over a rolling clip and vanish over the colour bars that
  // replaced it — a button that comes and goes by the kind of thing on the deck
  // rather than by whether there is anything to do.
  //
  // Ejecting is a source change like any other, which is why it is one line
  // rather than a teardown of its own: `selectOn` already stops the slot, drops
  // the stash, clears the cue and cancels whatever was in flight for that deck,
  // and a second path doing four of those five is how the fifth gets forgotten.
  const ejectOn = (key: StashSlot) =>
    key === 'a' ? selectOn('a', EMPTY_ON.a) : selectOn('b', EMPTY_ON.b)

  // Write a cue through to both the render loop and the panel. One place, because
  // a cue that reached the ref but not the engine is a loop the buttons claim is
  // running and the picture ignores.
  //
  // `head: false` drops the second read head and arms none, for a loop end being
  // dragged: arming loads an element, and a head parked at the old in-point would
  // play the lap from there.
  const writeCue = (key: StashSlot, next: Cue | null, head = true) => {
    cueRef.current[key] = next
    setCueState(p => ({ ...p, [key]: next }))
    const region = cueRegion(next)
    if (key === 'a') engineRef.current?.setVideoRegion(region)
    else engineRef.current?.setVideoRegionB(region)
    // The loop's second read head, armed here because this is the one place a
    // loop starts or stops existing. Fired and not awaited: it is a load, the
    // first lap wraps by seeking whether or not it has landed, and the only
    // thing waiting for it would achieve is to make marking a loop feel slow.
    const slot = slotOf(key)
    if (region === null || !head) dropHead(slot)
    else void armHead(slot, region.start)
  }

  // Dragging the seek bar out of a running loop lets go of the loop but keeps the
  // cue. The alternative is a bar that hauls you back inside the region on every
  // drag, which is a transport you cannot use — and the in-point is still where
  // you want to come back to, so throwing that away as well would be worse.
  const seekOut = (key: StashSlot, time: number) => {
    jump(key, time)
    const cur = cueRef.current[key]
    if (cueLooping(cur) && !insideCue(cur, time)) writeCue(key, dropLoop(cur))
  }

  // One press of a slot's cue button. The playhead comes from the element rather
  // than from the polled readout: the poll is a tenth of a second stale, and this
  // gesture is being beaten in time to something.
  const tapCueOn = (key: StashSlot) => {
    const v = (key === 'a' ? videoRef : videoBRef).current
    if (v === null || !Number.isFinite(v.duration)) return
    writeCue(key, tapCue(cueRef.current[key], v.currentTime, v.duration))
  }

  // Jump back to the cue and keep playing — the whole gesture on its own, with no
  // loop involved. Stabbed in time it is the stutter a DJ gets off a cue button;
  // it is also what makes an in-point worth marking before you know where the
  // out-point goes.
  //
  // Not through `seekA`, deliberately: that one reads a landing outside the region
  // as leaving the loop, and the cue is the one position that must never be taken
  // to mean that. A retrigger with no cue marked is a no-op rather than a jump to
  // zero, which would be a button that rewound the clip for no stated reason.
  const retriggerOn = (key: StashSlot) => {
    const cur = cueRef.current[key]
    if (cur !== null) jump(key, cur.in)
  }

  const clearCueOn = (key: StashSlot) => writeCue(key, null)

  // Drag one end of a running loop. The region follows every move, and
  // `settleCueOn` arms the read head once the hand lets go.
  const moveCueOn = (key: StashSlot, edge: CueEdge, time: number) => {
    const v = (key === 'a' ? videoRef : videoBRef).current
    const cur = cueRef.current[key]
    if (v === null || !cueLooping(cur)) return
    writeCue(key, moveCueEdge(cur, edge, time, v.duration), false)
  }

  // An in-point dragged past the playhead leaves it before the loop, where it
  // would play everything up to the new in-point first. The pump already wraps a
  // playhead left past the out-point.
  const settleCueOn = (key: StashSlot) => {
    const v = (key === 'a' ? videoRef : videoBRef).current
    const cur = cueRef.current[key]
    if (v !== null && cueLooping(cur) && v.currentTime < cur.in)
      jump(key, cur.in)
    writeCue(key, cur)
  }

  // A cue a link asked for, waiting for the clip it belongs to.
  //
  // It cannot simply be written at load time. Every path that puts a source on a
  // slot opens with stopSlot, which clears the cue on purpose — a cue is two
  // positions in one particular clip and must not outlive it — and most of those
  // paths are async (a fetched shelf clip, a YouTube resolve, last session's
  // stashed file). A cue set before them would be wiped by the very load it was
  // meant for. So it waits here and is claimed by `attach`, which is the one
  // funnel every video source ends up going through, and which runs after
  // stopSlot has had its say.
  const pendingCue = useRef<{ a: Cue | null; b: Cue | null }>({
    a: null,
    b: null,
  })
  // Claimed once, so that the *next* source change does not resurrect a cue the
  // link asked for two clips ago. Only a real element claims it: stopSlot's own
  // `attach(null)` is the clearing half and must not consume anything. The
  // claim also seeks the clip to the in-point (see `cueEntry`).
  const takePendingCue = (key: StashSlot, el: HTMLVideoElement) => {
    const want = pendingCue.current[key]
    if (want === null) return
    pendingCue.current[key] = null
    const at = cueEntry(want, el.currentTime)
    if (at !== null) jump(key, at)
    writeCue(key, want)
  }

  // The two slots, as data. Everything below that touches a <video> goes
  // through one of these, so the A and B paths are the same code reading a
  // different letter rather than two near-copies drifting apart.
  const adopt = () => routeAudio(vaporRef.current.playAudio)
  // Every source that reaches a slot passes through the three setters below, so
  // that is where the "what is on this slot" record is kept — one write per
  // source change, and no path can set a source without leaving one behind.
  //
  // That record is also why the two slots are built from one factory rather than
  // written out twice. The pattern in each setter is the same two steps in the
  // same order — remember what this slot now holds, then tell the engine — and
  // the failure mode of a second copy is not a crash but a slot that plays the
  // right picture and restores the wrong one after a device rebuild, because a
  // new source kind got added to A's `attach` and not to B's. Written once, the
  // two cannot drift.
  //
  // The factory takes the deck's letter and nothing else, and that is load-
  // bearing rather than tidy. It used to take a `wiring` descriptor holding the
  // slot's two refs and three closures over `engineRef`, and **passing that
  // object cost `useEngine` its memoization entirely**:
  //
  //     React Compiler could not optimize 2:
  //       src/ui/useEngine.ts  Cannot access refs during render   (x2)
  //         at makeSlot('a', …) — "Passing a ref to a function may read its
  //         value during render"
  //
  // Bisected with `pnpm compiler`: the parent of the commit that introduced the
  // factory optimizes, the factory commit does not, and both errors point at the
  // two call sites rather than at anything inside. A ref reaching a call during
  // render is enough — including one only *captured* by a closure in the object
  // passed, which is what `el => engineRef.current?.setVideoSource(el)` is. It is
  // the same fault slotView.ts records for `makeSlotView`, and the same cost:
  // `App` builds ~200 control rows off this hook, so an unmemoized `useEngine` is
  // all of them reconciling on writes that touched none of them.
  //
  // Taking the letter alone is what fixes it — nothing ref-ish crosses the call —
  // and it happens to be the better factoring anyway: there is no descriptor left
  // to pair with the wrong deck. Re-check with `pnpm compiler` if this grows a
  // parameter.
  const makeSlot = (id: StashSlot): VideoSlot => ({
    id,
    ref: id === 'a' ? videoRef : videoBRef,
    head: id === 'a' ? headARef : headBRef,
    typer: id === 'a' ? typerARef : typerBRef,
    rate: () => vaporRef.current.speed[id],
    // The three engine entry points below are separate methods per slot on
    // EngineApi (`setVideoSource` / `setVideoSourceB`), so which one to call is
    // the one thing about a deck that cannot be reached by indexing with `id`.
    // Everything else here — the refs, the four React mirrors, the cue, the
    // card — is now keyed, so this branch is the whole of the difference.
    attach: el => {
      lastSrc.current[id] = el === null ? { kind: 'none' } : { kind: 'video' }
      const eng = engineRef.current
      if (id === 'a') eng?.setVideoSource(el)
      else eng?.setVideoSourceB(el)
      // `null` is a retire rather than an arrival, and the difference matters
      // to the barrier below: every load path opens by stopping the slot, so a
      // retire that counted as arriving would settle the wait it just started.
      if (el !== null) {
        takePendingCue(id, el)
        arrived(id)
      }
    },
    setImage: (source, aspect) => {
      // Only A keeps its own aspect — B is staged to the raster with a 4:3 crop,
      // so its shader needs no aspect at all (see gpu/sources.ts). Passing it
      // for B would not be harmless: it would be recorded in `lastSrc` and
      // handed back on the next restore, describing a staging that never
      // happened.
      const kept = id === 'a' ? aspect : undefined
      const eng = engineRef.current
      const put = (still: typeof source, its?: number) => {
        lastSrc.current[id] = { kind: 'still', source: still, aspect: its }
        if (id === 'a') eng?.setImageSource(still, its)
        else eng?.setImageSourceB(still)
      }
      const failed = putPicture(
        () => put(source, kept),
        () => put(smpteBars()),
        () => {
          lastSrc.current[id] = { kind: 'noise', noise: 1 }
          if (id === 'a') eng?.setNoiseSource(1)
          else eng?.setNoiseSourceB(1)
        },
      )
      if (failed !== null) setError(`image: ${reason(failed)}`)
      arrived(id)
    },
    setNoise: kind => {
      lastSrc.current[id] = { kind: 'noise', noise: kind }
      const eng = engineRef.current
      if (id === 'a') eng?.setNoiseSource(kind)
      else eng?.setNoiseSourceB(kind)
      arrived(id)
    },
    setLive: kind => setLiveState(onDeck(id, kind)),
    setYtUrl: url => setYtUrlState(onDeck(id, url)),
    setName: name => setSourceName(onDeck(id, name)),
    clearCue: () => clearCueOn(id),
    card: () => cardRef.current[id],
    setCard: next => {
      cardRef.current[id] = next
      setCardState(onDeck(id, next))
    },
    onError: setError,
    release: el => engineRef.current?.audioState.releaseMedia(el),
    adopt,
  })
  const slotA = makeSlot('a')
  const slotB = makeSlot('b')
  const stopVideo = () => stopSlot(slotA)
  const stopVideoB = () => stopSlot(slotB)

  const slotOf = (key: StashSlot): VideoSlot => (key === 'a' ? slotA : slotB)

  // What a slot has off a pool. Deliberately not a release: the url this clears
  // is still on the element that is still playing, and stopSlot revokes whatever
  // `blob:` it retires. The only pick that has to be handed back by hand is one
  // that never reached a slot — see `rollFrom`.
  const setPick = (key: StashSlot, on: PoolPick | null) => {
    pickRef.current[key] = on
    setPickState(onDeck(key, on))
  }

  // Which load of a slot is the current one. Bumped by every path that gives a
  // slot a new source, and the answer it hands back is the test for "is this
  // reply still wanted".
  const loadSeq = useRef({ a: 0, b: 0 })

  // A slot is being given a new source, so anything still in flight for it is
  // stale. This is not hypothetical tidiness: a Commons roll spends up to two
  // requests and the cat photo is a fetch, so a slot can have a second or two of
  // network out while the user — who has been given no reason to wait — picks
  // something else. Without the token the late reply lands on top of whatever
  // they went to, and the caption then names a picture that is not on screen.
  //
  // Clearing the pool pick here rather than in each caller is the same
  // argument: every way out of a pool source passes through one of these, and a
  // ★ still offering to keep the roll after the slot moved to bars would keep
  // something nobody can see.
  // Dismissing the open dialog here is the other half of the same idea, and the
  // reason `useSourcePrompt` is one state rather than five: this runs on every
  // path that gives a slot a source, so the question that was being asked about
  // that slot goes away when it is answered — whoever answered it. Left to the
  // callers it was forgotten exactly once, by a kept roll played off the shelf,
  // which then went on playing behind the shelf.
  const beginLoad = (key: StashSlot): (() => boolean) => {
    const seq = (loadSeq.current[key] += 1)
    setPick(key, null)
    prompt.dismiss()
    waiting.current[key] = seq
    return () => loadSeq.current[key] === seq
  }

  // --- waiting for a source to land --------------------------------------
  //
  // Boot waits for both decks before it settles the frozen frame. What is stored
  // is the sequence number that began the wait, so a second load starting while
  // the first is outstanding replaces it, and a reply for a load the deck has
  // moved on from settles nothing.
  const waiting = useRef<{ a: number | null; b: number | null }>({
    a: null,
    b: null,
  })
  const arrived = (key: StashSlot) => {
    if (waiting.current[key] === loadSeq.current[key])
      waiting.current[key] = null
  }

  // How long to wait: a pool pick is a whole file off archive.org.
  const SETTLE_MS = 15_000

  // Resolves once neither deck has a load outstanding, or the deadline passes.
  // Polled rather than pushed: a load lands on one of three verbs across nine
  // paths, and a promise per path is nine chances to leak one — where a poll
  // cannot be forgotten and cannot be left dangling. Cheap, too, because
  // nothing calls this except a render between two frames.
  const idle = () => waiting.current.a === null && waiting.current.b === null
  const settleSources = (): Promise<void> =>
    new Promise(resolve => {
      if (idle()) {
        resolve()
        return
      }
      const until = Date.now() + SETTLE_MS
      const tick = () => {
        if (idle() || Date.now() > until) {
          resolve()
          return
        }
        setTimeout(tick, 8)
      }
      setTimeout(tick, 8)
    })

  // Everything that is true of *every* source change on a deck, said once: the
  // load is opened, whatever the slot held is retired, the picker lands on the
  // entry that names what is arriving, its caption is set, and what the deck
  // would reopen next session is let go of. B adds the one thing that is
  // genuinely its own — whether it is summing into the composite at all.
  //
  // These five steps were written out at nine call sites, in four different
  // orders, and the token was the part that went missing: `beginLoad`'s answer
  // is the only defence against a slow reply landing on a deck the user has
  // moved on from, and every path had to remember to keep it by hand. One of
  // them did not (the yt-dlp fetch, which is the longest wait of the lot). Now
  // committing a source *is* how you get the token, so there is nothing left to
  // forget.
  //
  // Two functions rather than one taking a key, because the mode unions are the
  // one place A and B genuinely differ — only B can be 'none' — and a shared
  // signature could only take them by widening to a union neither setter
  // accepts. The shared half is three lines and is not worth a cast to reach.
  const commitDeck = (key: StashSlot, stash: 'drop' | 'keep') => {
    const fresh = beginLoad(key)
    if (key === 'a') stopVideo()
    else stopVideoB()
    // `keep` is `adoptInto`'s alone, and it is not a nicety: a file *is* the
    // thing the stash remembers, and that path writes one straight afterwards —
    // including on the reopen, where dropping it here would erase the very entry
    // the reopen came from. Answering the parked "↺ reopen last session's file"
    // offer still happens either way, since a deck that has been given a source
    // must not go on offering to replace it.
    if (stash === 'drop') dropFile(key)
    else setPending(onDeck<Stashed | null>(key, null))
    // The addresses this deck was showing, which the next source is not. Cleared
    // here, and the paths that put one back set it
    // straight after this returns.
    setSrcUrl(onDeck(key, ''))
    setImgUrl(onDeck(key, ''))
    return fresh
  }

  const commitA = (
    mode: SourceMode,
    name = '',
    stash: 'drop' | 'keep' = 'drop',
  ): (() => boolean) => {
    const fresh = commitDeck('a', stash)
    setSourceMode(m => ({ ...m, a: mode }))
    setSourceName(onDeck('a', name))
    return fresh
  }

  const commitB = (
    mode: SourceBMode,
    name = '',
    stash: 'drop' | 'keep' = 'drop',
  ): (() => boolean) => {
    const fresh = commitDeck('b', stash)
    setSourceMode(m => ({ ...m, b: mode }))
    setSourceName(onDeck('b', name))
    // Off is a mode like any other here, so the enable follows the mode rather
    // than being a flag each caller sets: every source but 'none' means B is
    // summing, and 'none' is the one that means it is not.
    engineRef.current?.setSourceBEnabled(mode !== 'none')
    // Nothing is coming for 'none', so the wait the commit opened is answered
    // here. Left open, it held every settle that followed until its deadline.
    if (mode === 'none') arrived('b')
    return fresh
  }

  // A commit on whichever deck, for a mode both decks offer — which is every
  // mode but B's `none`, and `SharedMode` is exactly that intersection. The two above stay separate because the mode is the one pair
  // whose halves are genuinely different types (see the note on `onDeck`), so
  // the branch cannot be lifted into a keyed setter; what it *can* be is written
  // once here rather than at each of the six call sites that had it inline.
  const commitOn = (
    key: StashSlot,
    mode: SharedMode,
    name = '',
    stash: 'drop' | 'keep' = 'drop',
  ): (() => boolean) =>
    key === 'a' ? commitA(mode, name, stash) : commitB(mode, name, stash)

  // The built-in sources either slot can show, picked by mode name alone since
  // both slots offer the same set. Four are synthesised on the spot; cat and
  // the bundled clips are files under public/, so cat lands a fetch later —
  // the slot keeps showing whatever it had until then, exactly like the
  // ?iurl path — and a clip plays the same way a picked file does. Teletype
  // reads the slot's own text, since the mode name alone doesn't carry it.
  //
  // `fresh` is handed in rather than opened here, because the two callers that
  // are source *changes* have already opened one through `commit`, and a second
  // token would silence the first. The pool branch is the exception and says so:
  // `rollFrom` opens its own, since a roll can also be re-fired on a deck that
  // is already on that channel.
  const showGenerated = (
    slot: VideoSlot,
    mode: SourceMode | SourceBMode,
    fresh: () => boolean,
  ) => {
    if (mode === 'bars') slot.setImage(smpteBars())
    else if (mode === 'sweep') slot.setImage(sweep())
    else if (mode === 'tv static') slot.setNoise(1)
    else if (mode === 'vhs static') slot.setNoise(2)
    else if (mode === 'synth') slot.setNoise(3)
    else if (mode === 'teletype') printCard(slot, slot.card())
    else if (mode === 'cat' || mode === 'portrait')
      loadImage(mode === 'cat' ? CAT_URL : PORTRAIT_URL).then(
        bmp => {
          if (fresh()) slot.setImage(bmp, bmp.width / bmp.height)
        },
        (e: unknown) => {
          if (fresh()) setError(`image: ${reason(e)}`)
        },
      )
    else if (isClipId(mode)) playUrl(slot, clipUrl(mode))
    else if (isPoolMode(mode)) feeds.begin(slot.id, mode)
    else if (mode === 'none') arrived(slot.id)
  }

  // A pool pick onto a slot: the caption, the subject of the ★, and then the
  // picture. A still and a clip diverge only in the last of those — one decodes,
  // the other plays through the same <video> path a bundled clip uses. A Commons
  // transcode is CORS-clean off upload.wikimedia.org and an archive.org clip is a
  // same-origin `blob:`, and videoSlot.ts sets crossOrigin either way, so nothing
  // taints the texture upload.
  const showPick = (
    slot: VideoSlot,
    picked: PoolPick,
    fresh: () => boolean,
  ) => {
    // Whatever the slot was holding is retired here rather than when the request
    // went out — that is what keeps the old picture up while the roll is in
    // flight. It matters for the re-roll: the picker path stops the slot on its
    // way through, but the palette's row calls `rollFrom` directly, and a
    // time-lapse clip replaced without this would leave the previous element
    // playing, adopted by the audio graph and attached to nothing.
    stopSlot(slot)
    slot.setName(poolCaption(picked))
    setPick(slot.id, picked)
    // What a link can say about this pick, which is the file's own address or
    // nothing. Commons serves it to anyone off upload.wikimedia.org, with ranges
    // and CORS; an archive.org url is a `blob:` of this tab's own and names
    // nothing on the far end (sources/archive.ts), so that deck's link carries
    // its pool and the reader rolls their own.
    const shareable = picked.origin === 'commons' ? picked.url : ''
    setSrcUrl(onDeck(slot.id, picked.kind === 'video' ? shareable : ''))
    setImgUrl(onDeck(slot.id, picked.kind === 'photo' ? shareable : ''))
    if (picked.kind === 'video') playUrl(slot, picked.url)
    else
      loadImage(picked.url).then(
        bmp => {
          if (fresh()) slot.setImage(bmp, bmp.width / bmp.height)
        },
        (e: unknown) => {
          if (fresh()) {
            slot.setName('')
            setPick(slot.id, null)
            setError(`${picked.origin}: ${reason(e)}`)
          }
        },
      )
  }

  // A pick that lost its slot while it was in flight. Every reply from a pool
  // goes through here rather than being merely ignored: an archive.org roll has
  // already spent its download and is holding a blob url with the whole clip
  // behind it, and dropping the reference leaks that until the tab goes.
  const landPick = (
    slot: VideoSlot,
    picked: PoolPick,
    fresh: () => boolean,
  ): boolean => {
    if (fresh()) showPick(slot, picked, fresh)
    else releasePick(picked)
    return fresh()
  }

  // Roll a file out of a channel and show it, whichever pool the channel belongs
  // to. None of the latency blocks: like the cat photo and the ?iurl path, the
  // slot keeps showing whatever it had until the roll lands, so switching to a
  // channel never flashes a dead slot. On archive.org that wait is seconds rather
  // than milliseconds — the whole file is downloaded before anything can play
  // (sources/archive.ts has the measurement) — which is what the picker's band
  // heading warns about and why the old picture is left up.
  //
  // The caption is written twice on purpose. The first write is the only thing
  // on screen that says a request is out, and without it a pick reads as having
  // done nothing.
  // `aim` narrows the roll to a kind or to one pool: the deck's feed
  // topic.
  const rollFrom = (
    slot: VideoSlot,
    mode: PoolMode,
    aim: RollAim,
  ): Promise<PoolRef | null> => {
    const origin = MODE_ORIGIN[mode]
    // Read before `beginLoad` clears it: what is on the slot right now is what a
    // re-roll of the *same* source should try not to hand back. A roll on the
    // other source has nothing to avoid — the picture that is going away came
    // from somewhere else entirely.
    const showing = pickRef.current[slot.id]
    const avoid = showing?.origin === origin ? showing.title : ''
    const fresh = beginLoad(slot.id)
    slot.setName('rolling…')
    return rollPool(origin, {
      avoid,
      onProgress: downloading(slot, fresh),
      kind: aim.kind,
      topic: aim.topic,
    }).then(
      picked =>
        landPick(slot, picked, fresh)
          ? { origin: picked.origin, title: picked.title, kind: picked.kind }
          : null,
      (e: unknown) => {
        if (fresh()) {
          slot.setName('')
          setError(`${origin}: ${reason(e)}`)
        }
        return null
      },
    )
  }

  // Another file out of whichever deck is on a feed, for hands that are not on
  // the sidebar — the command palette's row, and the keyboard through it. A wins
  // when both are on one, since A is the picture; a set with a feed on B alone
  // still gets the command.
  const rollAgain = () => {
    if (feedShowing(feeds.feeds.a, sourceMode.a)) feeds.next('a')
    else if (feedShowing(feeds.feeds.b, sourceMode.b)) feeds.next('b')
  }

  // A shelf clip onto a deck by its id, resolving to whether it landed. A clip
  // whose read grant has lapsed is parked for a click, since nothing but a
  // gesture can renew it, and counts as not landed.
  const shelfClipOn = (
    key: StashSlot,
    id: string,
    name: string,
  ): Promise<boolean> =>
    openClipById(id).then(
      open => {
        if (open === null) {
          setError(`${name === '' ? id : name}: no longer on the shelf`)
          return false
        }
        if (open.at === 'pool') {
          return showRef(key, open.ref, 'library')
        }
        if (open.needsGesture) {
          setPending(
            onDeck<Stashed | null>(key, {
              ...open,
              at: 'file',
              mode: 'library',
            }),
          )
          return false
        }
        return open.open().then(
          file => {
            loadClip(key, file, { id, name: open.name })
            return true
          },
          (e: unknown) => {
            setError(`${open.name}: ${reason(e)}`)
            return false
          },
        )
      },
      (e: unknown) => {
        setError(`${name === '' ? id : name}: ${reason(e)}`)
        return false
      },
    )

  // One named file onto a slot, off the shelf or out of the browser. Resolved
  // rather than replayed from a stored url (sources/pool.ts says why), so this is
  // a request like a roll and not an assignment — hence the caption saying so
  // while it is out.
  //
  // The mode lands on whichever surface the click came from rather than on the
  // channel the file was originally rolled out of, even where that is known: the
  // caption reopens whatever the mode names, and on a channel that caption
  // *rolls*, which would throw away the very picture the user just chose.
  const showRef = (
    key: StashSlot,
    ref: PoolRef,
    mode: ListMode,
  ): Promise<boolean> => {
    setError('')
    const slot = slotOf(key)
    const fresh = commitOn(key, mode)
    slot.setName('opening…')
    return resolvePool(ref, downloading(slot, fresh)).then(
      picked => landPick(slot, picked, fresh),
      (e: unknown) => {
        if (fresh()) {
          slot.setName('')
          setError(`${ref.origin}: ${reason(e)}`)
        }
        return false
      },
    )
  }

  // Both decks' feeds (ui/useFeeds.ts). A feed item is a file upstream or a
  // shelf clip, and each goes up the way a click in the browser or on the
  // shelf would put it up.
  const feeds = useFeeds({
    modeOf: key => (key === 'a' ? sourceMode.a : sourceMode.b),
    roll: (key, mode, aim) => rollFrom(slotOf(key), mode, aim),
    show: (key, item: FeedItem, mode) =>
      item.at === 'ref'
        ? showRef(key, item.ref, mode)
        : shelfClipOn(key, item.id, item.name),
    land: (key, held) => landPick(slotOf(key), held, beginLoad(key)),
    fail: message => setError(message),
  })

  // Decode a still into a slot. A passes the source's own aspect so compose
  // letterboxes it; B ignores the argument.
  const showImage = (slot: VideoSlot, src: Blob | File) => {
    decodeImage(src).then(
      bmp => slot.setImage(bmp, bmp.width / bmp.height),
      (e: unknown) => setError(`image: ${reason(e)}`),
    )
  }

  // A picked (or reopened) file into a slot: stills decode, everything else
  // plays from a blob url.
  const showFile = (slot: VideoSlot, file: File) => {
    if (file.type.startsWith('image/')) showImage(slot, file)
    else playUrl(slot, URL.createObjectURL(file))
  }

  // A file becomes the slot's source: the same steps whether it was just
  // picked, reopened from last session, taken off the shelf, or re-granted by a
  // click. `mode` is which picker entry the slot lands on, and a clip off the
  // library has to land on the library — the caption under the picker reopens
  // whatever the mode names, and a shelf clip that read as `file` would offer
  // the OS dialog where the shelf belongs.
  const adoptInto = (key: StashSlot, file: File, mode: 'file' | 'library') => {
    // 'keep', because this is the one path whose caller writes the stash itself
    // — and the one that reopens *from* it, where dropping it would erase what
    // the reopen came from. See commitDeck.
    commitOn(key, mode, file.name, 'keep')
    showFile(slotOf(key), file)
  }

  // A clip off the shelf, into whichever deck the dialog was opened for. The
  // stash line is the only thing kept beyond the session — the library already
  // owns the handle and the grant, so remembering the *entry* is what lets the
  // slot come back on this clip without a second copy of it anywhere.
  const loadClip = (
    key: StashSlot,
    file: File,
    clip: { id: string; name: string },
  ) => {
    setError('')
    adoptInto(key, file, 'library')
    stashClip(key, clip).catch((e: unknown) =>
      debugLog('DEBUG stash failed', reason(e)),
    )
  }

  const dropFile = (key: StashSlot) => {
    setPending(onDeck<Stashed | null>(key, null))
    clearStash(key).catch((e: unknown) =>
      debugLog('DEBUG unstash failed', reason(e)),
    )
  }

  // What the slot held last session, put back. A kept roll off the shelf is a
  // request and comes straight back; a copied stash opens straight away too; a
  // disk handle whose read permission died with the page needs a click, so it is
  // parked in `pending` for the caption to offer instead. The parking used to be
  // a setter handed in by the caller, because there was one per deck; with
  // `pending` keyed there is nothing left for a caller to choose, and `key` was
  // already being passed.
  const reopenStashed = (key: StashSlot) => {
    readStash(key).then(
      stashed => {
        if (stashed === null) return
        if (stashed.at === 'pool') {
          void showRef(key, stashed.ref, 'library')
        } else if (stashed.needsGesture)
          setPending(onDeck<Stashed | null>(key, stashed))
        else
          stashed.open().then(
            file => {
              adoptInto(key, file, stashed.mode)
            },
            (e: unknown) => {
              debugLog('DEBUG stash reopen failed', reason(e))
              dropFile(key)
            },
          )
      },
      (e: unknown) => debugLog('DEBUG stash read failed', reason(e)),
    )
  }

  // The click the parked handle was waiting for. requestPermission runs on the
  // gesture's transient activation, which is why `open` is called with nothing
  // awaited in front of it. Only a disk stash is ever parked — a kept roll needs
  // no gesture and has already been put back above.
  const reopenPending = (key: StashSlot) => {
    const stashed = pending[key]
    if (stashed?.at === 'file')
      stashed.open().then(
        // `adoptInto` is what clears the park, since every way out of it ends
        // there — the grant landing, or another source arriving first.
        file => {
          adoptInto(key, file, stashed.mode)
        },
        (e: unknown) => setError(`reopen ${stashed.name}: ${reason(e)}`),
      )
  }

  // Picking a file. Chromium's picker hands back a handle worth remembering, so
  // prefer it; without one the hidden <input> is the only way in. Either way a
  // cancelled dialog leaves the current source untouched.
  const pickFile = (
    key: StashSlot,
    input: RefObject<HTMLInputElement | null>,
    onFile: (file: File) => void,
  ) => {
    if (canPickHandle())
      pickHandle().then(
        picked => {
          if (picked !== null) {
            onFile(picked.file)
            keepFile(key, picked.file, picked.handle)
          }
        },
        (e: unknown) => setError(`open: ${reason(e)}`),
      )
    else input.current?.click()
  }

  // Download a clip and hand it to the slot. What differs between A and B —
  // the mode enum, B's enable flag — stays with the callers below.
  //
  // The caption goes through `slot.setName` rather than a setter passed in: the
  // slot handed over already carries its own, and reaching through it for the
  // sibling (`slot.setYtUrl`) on the very next line is what this always did.
  //
  // `fresh` is the deck's load token, and this is the path that needs it most:
  // yt-dlp fetches the whole clip through the dev bridge, which is the longest
  // wait in the app by some way, and it is the one anybody is most likely to
  // give up on. Without the check the download lands whenever it lands — a new
  // element attached to the engine over whatever the user went to instead, under
  // a picker still naming that other source, and a failure clearing *its*
  // caption and raising a banner about a deck that moved on minutes ago.
  const downloadYouTube = (
    slot: VideoSlot,
    url: string,
    secs: number,
    fresh: () => boolean,
    onLoaded: () => void,
    onFail: () => void,
  ) => {
    const label = clipLabel(url)
    slot.setYtUrl(url)
    slot.setName(`yt-dlp: ${label} — fetching…`)
    // The bridge reports what yt-dlp is doing while it does it, which is what
    // turns the longest wait in the app from an ellipsis into a number. The
    // merge is the one step with no bytes to count: ffmpeg is reading two files
    // that have already arrived.
    const stopWatching = watchClipUrl(url, secs, at => {
      if (fresh())
        slot.setName(
          `yt-dlp: ${label} — ${at.merging ? 'merging…' : fetchingBytes(at.loaded, at.total)}`,
        )
    })
    fetchClipUrl(url, secs)
      .finally(stopWatching)
      .then(
        blob => {
          // Nothing is allocated for a stale reply: the object url is made here
          // rather than before the check precisely so a dropped download is
          // dropped whole, and the blob goes with the reference.
          if (!fresh()) return
          playUrl(slot, URL.createObjectURL(blob))
          slot.setName(`yt-dlp: ${label}`)
          onLoaded()
        },
        (e: unknown) => {
          if (!fresh()) return
          setError(`yt-dlp: ${reason(e)}`)
          slot.setName('')
          onFail()
        },
      )
  }

  // The shelf's half of the same verb: a fetched clip clicked on the shelf is
  // the URL it was kept as, fetched again. Nothing is added back to the shelf
  // from here — it is already on it, which is where the click came from.
  const loadYtUrl = (key: StashSlot, url: string, secs: number) => {
    loadYouTubeOn(key, url, secs)
  }

  // The teletype dialog's commit: put the deck on teletype and print the card.
  // Unlike `retypeOn` below this is a source change, so it goes through
  // `commitOn` and retires whatever the deck was holding.
  const loadTeletypeOn = (key: StashSlot, patch: Partial<TeletypeCard>) => {
    if (engineRef.current) {
      setError('')
      commitOn(key, 'teletype')
      printOn(slotOf(key), patch)
    }
  }

  // Editing a card that is already up. Safe to call on every keystroke and
  // every painted block: it redraws the card and touches nothing else — no
  // source switch, no file dropped, no reveal replayed.
  //
  // It deliberately does nothing when the slot is on something else. The dialog
  // can be opened over a webcam or a clip, and those are only given up once
  // something is actually sent — typing a letter into a box should not pull the
  // camera out from under the picture.
  const retypeOn = (key: StashSlot, patch: Partial<TeletypeCard>) => {
    const mode = sourceMode[key]
    if (engineRef.current && mode === 'teletype')
      printOn(slotOf(key), patch, true)
  }

  // Picking a source, on either deck. One ladder rather than two, because the
  // question each rung asks is not per-deck: does this mode put a picture up
  // now, or ask something first? Written out twice, the two had to be kept in
  // step by hand and nothing caught a rung added to one and not the other —
  // which is a mode that silently does nothing on B.
  //
  // What genuinely differs is which modes each deck offers, and the union
  // already says it: `none` is B's alone, so the rung that names it cannot fire
  // on A even though the key does not narrow.
  const selectOn = (key: StashSlot, mode: SourceMode | SourceBMode) => {
    if (engineRef.current) {
      // Every source change starts here (file picks too — the file dialog is
      // only opened from this handler), so clear any stale failure banner once.
      setError('')
      if (mode === 'file') {
        // For file, wait until a file is actually picked before touching state:
        // cancelling the OS dialog then leaves the current source untouched.
        pickFile(key, key === 'a' ? fileInputRef : fileInputBRef, file =>
          adoptInto(key, file, 'file'),
        )
      } else if (isPrompt(mode)) {
        // The same deferral for all five: the shelf is a list until one of its
        // rows is clicked, the box is empty until a URL is typed, the card is
        // whatever the dialog comes back with, and the camera is not asked for
        // (nor its permission spent) until Continue. Backing out of any of them
        // leaves the deck — and its source — exactly as it was.
        prompt.ask(mode, key)
      } else if (mode === 'screen') {
        // No dialog of our own: the browser's picker *is* the confirmation, and
        // this handler still holds the click's transient activation, which
        // getDisplayMedia requires.
        startScreen(key)
      } else if (mode === 'none') {
        // B going off, and only B: 'none' is not in A's union, so this is
        // unreachable for A. Nothing to show, so it commits and stops.
        commitB(mode)
      } else {
        showGenerated(slotOf(key), mode, commitOn(key, mode))
        // B's stock bars sum their blanking and their stripes straight into
        // the synth's flat patterns, so picking the synth takes them off.
        if (key === 'a' && mode === 'synth' && sourceMode.b === 'bars') {
          commitB('none')
        }
      }
    }
  }

  // Share a window, a tab or a whole display into a slot. Unlike the webcam
  // path this asks *before* giving up the current source: the picker is a
  // second surface the user can back out of, and a cancel there should leave
  // the picture exactly as it was rather than on a dead slot.
  //
  // A window is not a signal source in the NTSC sense, so nothing about the
  // stream is special downstream — it lands on the same <video> a picked file
  // does, and the whole chain damages it identically. Picking *this* window is
  // worth knowing about: the tab re-shooting its own output is a real optical
  // feedback loop, drawn by the compositor instead of by fbMix.
  const startScreen = (key: StashSlot) => {
    shareScreen().then(
      stream => {
        setError('')
        // What the picker was pointed at, for the caption. Firefox names the
        // window in the track label; where that is blank the surface kind is
        // still worth saying, since "monitor" and "window" behave differently
        // once you go looking for the app's own output in the share.
        const track = stream.getVideoTracks()[0]
        const name =
          track === undefined || track.label === ''
            ? (track?.getSettings().displaySurface ?? 'screen')
            : track.label
        commitOn(key, 'screen', name)
        // A share the user ended from the browser's own bar leaves the slot
        // holding a frozen last frame, so each deck says "the feed went" the way
        // it can. A gets snow, which is what a set with nothing on its input
        // shows and the clearest thing this app has to say. B is optional by
        // nature, so B goes off instead: summing static into the composite would
        // be a bigger change to the look than letting go of a share asks for.
        playStream(slotOf(key), stream, () =>
          key === 'a' ? selectOn('a', 'tv static') : selectOn('b', 'none'),
        )
      },
      (e: unknown) => {
        // Cancelling the picker rejects too, and that is not a failure worth a
        // banner — the source the user backed away from is still on screen.
        if (!isAbort(e)) setError(`screen: ${reason(e)}`)
      },
    )
  }

  // Actually opens the device once the user confirms; deviceId '' takes the
  // OS default, otherwise pins the chosen capture device (e.g. an RCA grabber).
  // No resolution constraint — composite dongles deliver 720x480, so we take
  // whatever the device negotiates rather than forcing 1280x720.
  //
  // The deck is given up only once a device has actually been handed over —
  // the same rule startScreen follows, arrived at from the other direction.
  //
  // It used to stop the slot before asking, and what that cost is worth writing
  // down, because it was invisible rather than obviously broken: measured with
  // getUserMedia forced to reject, deck A on a playing clip came back with the
  // *identical* frame signature and the picker still reading `clip-popeye`. Not
  // a black slot — `stopSlot` retires the element and the GPU keeps the last
  // texture it was given — so a refused camera silently turned a playing clip
  // into a still of itself, under a picker that went on naming the clip. The
  // only thing that said otherwise was the banner.
  //
  // The banner stays, which is where this parts company with startScreen. There
  // the browser's picker *is* the confirmation, so cancelling it is a choice
  // made on the only surface in play; here the app's own dialog asked first,
  // and the permission prompt is a second gate the user may never connect to
  // the click — a site already blocked rejects with no prompt at all, and
  // silence would read as the Continue button doing nothing.
  const startWebcam = (key: StashSlot, deviceId: string) => {
    const current = engineRef.current
    if (current) {
      const video = deviceId === '' ? true : { deviceId: { exact: deviceId } }
      navigator.mediaDevices.getUserMedia({ video }).then(
        stream => {
          commitOn(key, 'webcam')
          playStream(slotOf(key), stream)
          // Capture cards weave interlaced fields, so combing shows on motion;
          // bob-deinterlace on by default for this source (toggle in the deck's
          // own Signal group). Each deck has its own, because each deck can be
          // on a different grabber and only one of them need be interlaced.
          current.setControl(key === 'a' ? 'deint' : 'deintB', 1)
          const active = stream.getVideoTracks()[0]?.getSettings().deviceId
          setWebcamDeviceId(onDeck(key, active ?? ''))
          // Labels populate only after this grant, so enumerate now.
          navigator.mediaDevices
            .enumerateDevices()
            .then(devices =>
              setVideoDevices(devices.filter(d => d.kind === 'videoinput')),
            )
            .catch(() => {})
        },
        (e: unknown) => setError(`capture: ${reason(e)}`),
      )
    }
  }

  // The hidden <input> path, so a browser without the handle picker still loads
  // files — its pick carries no handle, so the stash falls back to a copy.
  const takeFileOn = (key: StashSlot, file: File | undefined) => {
    if (file && engineRef.current) {
      adoptInto(key, file, 'file')
      keepFile(key, file, undefined)
    }
  }

  const reopenFileA = () => reopenPending('a')
  const reopenFileB = () => reopenPending('b')

  // Both slots feed the clip through the same blob-backed <video> path as a
  // picked file. What differs is where a failed download leaves the deck: A
  // stays on whatever it had, since it is still patched to something, while B
  // goes off — an optional input that could not fetch its clip has nothing to
  // sum, and leaving it enabled would mix a dead slot into the composite.
  const loadYouTubeOn = (
    key: StashSlot,
    url: string,
    secs: number,
    onLoaded: () => void = () => {},
  ) => {
    const current = engineRef.current
    const trimmed = url.trim()
    if (current && trimmed !== '') {
      setError('')
      const fresh = commitOn(key, 'youtube')
      downloadYouTube(
        slotOf(key),
        trimmed,
        secs,
        fresh,
        () => onLoaded(),
        () => {
          if (key === 'b') {
            setSourceMode(m => ({ ...m, b: 'none' }))
            current.setSourceBEnabled(false)
          }
        },
      )
    }
  }

  // An address typed into the URL box, or read back off a link's `?vurl`. The
  // whole of it is a `<video>` pointed at someone else's server: no bridge, no
  // download step and nothing kept, which is what separates this from the
  // yt-dlp path above and what lets it ship in a production build.
  //
  // Whether the far end allows it is the far end's to say, and two answers come
  // back differently. A server that refuses the range request or the origin
  // fails the element, which raises the banner every other clip failure does.
  // One that serves the bytes but sends no `Access-Control-Allow-Origin` plays
  // the clip and taints the texture upload, so the picture never leaves the
  // element — the hint under the box is where that is said, since nothing in the
  // failure itself names CORS.
  const loadUrlOn = (key: StashSlot, url: string) => {
    const trimmed = url.trim()
    if (engineRef.current && trimmed !== '') {
      setError('')
      const slot = slotOf(key)
      commitOn(key, 'url', urlName(trimmed))
      setSrcUrl(onDeck(key, trimmed))
      stopTyping(slot)
      playUrl(slot, trimmed)
    }
  }

  const imageError = (e: unknown) => setError(`image: ${reason(e)}`)

  // Put a parsed link on an engine. The parsing itself is pure and tested
  // (urlParams.ts); what is left here is only the applying, in the one order
  // that matters: the speeds land before any clip loads, since a new element
  // reads its playback rate off vaporRef at creation.
  //
  // Two callers, and `boot` is the difference between them. A link arriving at
  // page load is one; a board pasted or scripted onto a running engine is the
  // other. Only boot decides what to do about last session's file, so a later
  // board that names no source leaves the deck alone.
  // `EngineApi` rather than `Engine`, because after a device-loss rebuild the
  // live engine is a different object from the one boot saw.
  const applySession = (eng: EngineApi, params: SessionParams, boot = true) => {
    // `?surprise` arrives on a rolled look rather than the landing one. The
    // link's own controls go on top, so `?surprise&set=noiseIre:9` is a roll
    // with that one knob pinned. Source B is not up yet at this point, so the
    // roll stays out of the A/B group either way.
    //
    // The view controls come back out of the roll, the same rule `useMix.
    // surprise` follows and for the same reason: a preset may be a *view*
    // preset — 'magnifier' winds the magnifier control to 5 — so a roll
    // that drew one opened the app on a wall of phosphor grain rather than on a
    // picture. Clicking that chip yourself is a deliberate move and stays
    // untouched; landing on it because a link said `?surprise` reads as the app
    // having failed to load. Measured when 'across the room' was still in the
    // list (it wound the other way, to 0.42): two of six boot rolls came up as
    // a stamp-sized set in a dark room.
    //
    // The button path pinned these to wherever the magnifier already was and
    // this one pinned nothing, which is one verb with two rules. Here there is
    // no "already" to keep — nobody has framed anything on a fresh boot — so
    // stock is what it pins to. `?surprise&set=crtZoom:0.42` still works: the
    // link's own controls land after this and outrank it.
    if (boot && params.surprise) {
      eng.applyControls(
        rollControls(randomPresetMix(false, args.rand), DEFAULT_CONTROLS),
      )
    }
    // The packed look failed its seal (packed.ts), so `params.controls` has none
    // of it. Said on the banner rather than opened on a prefix of the look: a
    // link that arrives short is one that was cut in a chat window, and the
    // sender's picture is the one thing the reader cannot check for themselves.
    if (params.damaged) {
      setError(
        'link: the board in ?p= is damaged (a character lost or changed on the way), so the picture is stock',
      )
    }
    eng.applyControls(params.controls)
    // The link asked to be kicked off (snow.ts): a burst of snow over the board
    // that just landed, healing back onto it.
    //
    // After the look and not before it, because the burst travels from wherever
    // the board rests and reads the board to find its own peak — a look already
    // noisier than the burst must not be cleaned by it. Boot only: a board
    // landing later meets loops that are already running.
    if (boot && params.snow !== null) {
      eng.startFault(snowPlan(eng.getControls(), params.snow))
    }
    // Armed before any source is touched, and claimed by whichever load the link
    // goes on to start (see takePendingCue). A link that names no clip leaves
    // these sitting unclaimed, which is correct: there is nothing to cue.
    pendingCue.current = { a: params.cueA, b: params.cueB }
    // Before any clip loads, because `playUrl` makes its element synchronously
    // and the element reads its rate off vaporRef as it is made. Through
    // `changeSpeed`, so a deck the link leaves alone takes the speed too.
    changeSpeed('a', params.vapor.speedA)
    changeSpeed('b', params.vapor.speedB)
    // Before either source is shown: the teletype card is typed out of the
    // slot's own text, so the link's text has to be on the slot by then.
    if (params.card !== null) slotA.setCard(params.card)
    if (params.cardb !== null) slotB.setCard(params.cardb)
    // Both decks are set here, in one synchronous body, which is the one place
    // in this file where the paired records could be got wrong in a way nothing
    // would report: `setSourceMode({ ...sourceMode, a: … })` twice reads the same
    // render-time record both times and the second write drops the first, so
    // `?src=…&srcb=…` would boot with A's source lost. The functional form below
    // is what makes the two writes independent, and it is not optional here.
    const src = params.src
    if (src === 'webcam') {
      selectOn('a', 'webcam')
    } else if (src !== null) {
      // `beginLoad` rather than the `commit` pair the picker uses: what the link
      // says about the stash is decided below, once every param has been read
      // (`linkNamesA`), and committing here would answer that question early —
      // for `?src=` alone, and before `?vurl=` had been looked at.
      //
      showGenerated(slotA, src, beginLoad('a'))
      setSourceMode(m => ({ ...m, a: src }))
    }
    const srcb = params.srcb
    // The same rung A gets, and it has to be here rather than left to
    // `showGenerated`: a camera is not generated, so a link naming one on B
    // without this would silently leave B on whatever it booted with, under a
    // picker that had been told to read 'webcam'.
    //
    // A link can now name a camera on both decks, and one dialog can be open at
    // a time (useSourcePrompt.ts) — so A is the deck it opens for, because A is
    // the picture. Without the guard the two asks would race in source order and
    // B would quietly win. B is left on its default rather than opened
    // unasked: the second camera is one more pick, against a permission the
    // first one has already spent.
    if (srcb === 'webcam') {
      if (src !== 'webcam') selectOn('b', 'webcam')
    } else if (srcb !== null) {
      eng.setSourceBEnabled(srcb !== 'none')
      showGenerated(slotB, srcb, beginLoad('b'))
      setSourceMode(m => ({ ...m, b: srcb }))
    }
    // `beginLoad` in each of the three below is what makes "the link named an
    // address as well as a mode, so the address wins" true rather than a race:
    // ?src= has already been applied above, and where that mode was a Commons
    // channel its roll is still out. Without the token the roll would land on
    // top of the still the link actually named.
    if (params.iurl !== null) {
      const url = params.iurl
      const fresh = beginLoad('a')
      // Recorded before the decode rather than after it: the address bar is
      // rewritten a quarter-second in, and a still that takes longer than that
      // would otherwise be dropped from the link it arrived on.
      setImgUrl(onDeck('a', url))
      loadImage(url).then(bmp => {
        if (!fresh()) return
        // A link naming both ?src=teletype and a still means the still: stop
        // the reveal or it goes on typing over the picture that just landed.
        stopTyping(slotA)
        slotA.setImage(bmp, bmp.width / bmp.height)
        setSourceMode(m => ({ ...m, a: 'file' }))
        setSourceName(onDeck('a', urlName(url)))
      }, imageError)
    }
    if (params.iurlb !== null) {
      const url = params.iurlb
      const fresh = beginLoad('b')
      setImgUrl(onDeck('b', url))
      loadImage(url).then(bmp => {
        if (!fresh()) return
        stopTyping(slotB)
        slotB.setImage(bmp)
        eng.setSourceBEnabled(true)
        setSourceMode(m => ({ ...m, b: 'file' }))
        setSourceName(onDeck('b', urlName(url)))
      }, imageError)
    }
    // Both go through the same verb the URL box does, which is what puts B back
    // on as well: `commitB` reads the enable off the mode it is given, so no
    // caller has to remember it.
    if (params.vurl !== null) loadUrlOn('a', params.vurl)
    if (params.vurlb !== null) loadUrlOn('b', params.vurlb)
    // Audio is left off however the link arrived: browsers block unmuted
    // autoplay without a gesture, so a restored clip must load muted and the
    // user re-enables sound with one click on the panel toggle.
    vaporRef.current = {
      speed: vaporRef.current.speed,
      reverb: params.vapor.reverb,
      dry: params.vapor.dry,
      playAudio: false,
    }
    setReverb(params.vapor.reverb)
    setDry(params.vapor.dry)
    if (params.caption !== '') {
      changeCaption(params.caption)
    } else if (wantsWords(params.controls)) {
      changeCaption(CAPTION_SEED)
    }
    if (params.yt !== null) loadYouTubeOn('a', params.yt, WHOLE_CLIP)
    if (params.ytb !== null) loadYouTubeOn('b', params.ytb, WHOLE_CLIP)
    // Boot only: what follows is a question about last session's file.
    if (!boot) return
    // Whatever the link did not speak for, the slot's own last pick fills —
    // reopened from the stashed copy, after the vaporwave settings above, since
    // a new element reads its playback rate at creation. A link that *does* name
    // the slot wins and the stash goes with it: leaving it would resurrect a
    // file the user has moved on from on the next bare load.
    const linkNamesA =
      params.src !== null ||
      params.iurl !== null ||
      params.vurl !== null ||
      params.yt !== null
    const linkNamesB =
      params.srcb !== null ||
      params.iurlb !== null ||
      params.vurlb !== null ||
      params.ytb !== null
    // …unless the user has said not to (Advanced › on reload). Off, neither
    // branch runs: the deck stays on whatever the link or the defaults put
    // there, and the stash entry is left alone so switching back on picks it up
    // again. Read at the moment of the boot rather than passed in, because that
    // is the only moment it is asked — a mid-session change is a statement about
    // the *next* load and must not reach back into this one.
    const reopen = reopensOnLoad()
    if (linkNamesA) dropFile('a')
    else if (reopen) reopenStashed('a')
    if (linkNamesB) dropFile('b')
    else if (reopen) reopenStashed('b')
    void settleSources().then(() => eng.settleFreeze())
    debugLog('DEBUG engine ready')
  }

  // A link's session put on the live engine, without the parts that belong to
  // page load.
  const showSession = (params: SessionParams) => {
    const eng = engineRef.current
    if (eng !== null) applySession(eng, params, false)
  }

  // The device this tab cannot afford, declined out loud instead of spent.
  //
  // A tab that has destroyed a presenting device stops being given animation
  // frames, and a reload lands in the same hole (docs/adr/0004). So the app stops
  // one short and says so on a screen that can still be read, offering the one
  // action that works: this URL in a new tab, which carries the whole look because
  // the address bar is kept current (useUrlState).
  //
  // The override is not a formality. The ceiling is a measurement from one
  // browser on one OS, and on a browser without the bug a refusal to rebuild
  // would be the app breaking itself over someone else's fault — so the spend
  // stays available, it just stops being automatic.
  const declineDevice = (body: string, spend: () => void) => {
    trace.add(
      'gpuBudget',
      `declined at ${gpuBuilds()} in this page, ${gpuReleases()} destroyed`,
    )
    trace.flush(true)
    console.error(
      `Declining to create WebGPU device ${gpuBuilds() + 1} in this page: this tab has destroyed ${gpuReleases()} device${gpuReleases() === 1 ? '' : 's'} that had been presenting, and a tab that has done that stops being given animation frames — a reload does not clear it. Open this URL in a new tab (?gpubudget=ignore disables this gate).`,
    )
    reportError('budget', body, true)
    setFatal({
      title: 'This tab cannot safely open another GPU device',
      body,
      kind: 'budget',
      onOverride: () => {
        trace.add('gpuBudget', 'overridden')
        setFatal(null)
        spend()
      },
    })
  }

  // An effect's cleanup return is conditional by nature (React's own documented pattern).
  // oxlint-disable-next-line typescript/consistent-return
  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas) {
      // Whatever the last session managed to write before it wedged.
      reportPreviousTrace()
      applyCanvasSize()
      // Keep the drawing buffer matched to the element as the panel hides or
      // the window enters fullscreen, so the picture never stretches.
      const ro = new ResizeObserver(applyCanvasSize)
      ro.observe(canvas)
      // Everything a new engine needs before it is allowed to be the live one:
      // the refs the rest of the hook writes through, and the callbacks that
      // report on it. Shared by the boot and the rebuild.
      const wire = (created: Engine) => {
        engineRef.current = created
        setEngine(created)
        window.vf = created
        // Read after the engine exists, so it counts the device this one is on —
        // and it does not always go up, because an engine replaced for a reason
        // that was not the device's fault inherits the one it had.
        setBudget({
          builds: gpuBuilds(),
          releases: gpuReleases(),
          atRisk: gpuAtRisk(),
        })
        created.onGpuError = m => {
          trace.add('gpuError', m.slice(0, 120))
          trace.flush(true)
          setError(`gpu: ${m}`)
          reportError('gpu', m, false)
        }
        // Where each slot's second read head is offered from. Set here rather
        // than beside the region, so a rebuilt engine gets one too: the elements
        // played straight through the device loss — they are the browser's, not
        // the GPU's — so a loop that was running keeps its head along with its
        // region in `succeed` below.
        created.setVideoRelay((start, end) => promoteHead(slotA, start, end))
        created.setVideoRelayB((start, end) => promoteHead(slotB, start, end))
        // Where a take's frames come from. One opener for both decks, because
        // it is a function of the url and nothing else — unlike the relay, which
        // has to name which slot's elements it is swapping.
        //
        // It declines by returning null, which is most sources: a webcam and a
        // generated mode have no file, a YouTube embed is not ours to fetch, and
        // the demuxer refuses anything it cannot read a sample table out of.
        // Every one of those leaves that deck on the wall-rate element, exactly
        // as it was before the pull existed.
        created.setVideoPullOpener(url => openPullFromUrl(url))
        // A gpu fault the outgoing engine reported on its way out.
        setError('')
      }

      const boot = (created: Engine) => {
        wire(created)
        // The engine read `?dbg=` for itself; pick it up so the stage badge
        // says which tap a link arrived on rather than claiming the picture.
        setTap(created.getDbgView())
        // Through the slots rather than straight at the engine, so the
        // landing sources are recorded like every other source and a device
        // lost before the user has touched anything still comes back on
        // them.
        showGenerated(slotA, HOME_SOURCE.a, beginLoad('a'))
        showGenerated(slotB, HOME_SOURCE.b, beginLoad('b'))
        created.setSourceBEnabled(true) // B defaults to bars; ?srcb=none to opt out
        // The stored answer, which is what this render read the flag as:
        // the effect is mount-once, so nothing has moved it yet.
        created.setSoundOut(soundOut)
        applySession(created, parseSessionParams(pageSearch()))
        // Last, because wiring the engine and loading a source clear the banner.
        if (created.feedFault !== null)
          setError(
            'This GPU could not build the faults on A or B alone, so presets that use them look cleaner here.',
          )
      }

      // A lost device is not the end of the session. The page is intact — what
      // went away is the GPU-side half — so the new engine is handed back
      // everything the user chose: the controls as the panel has them at the
      // moment of the swap, the debug tap, whether B is summing, and each
      // slot's source. The audio graph moves over, so the music does not stop
      // and the clips stay adoptable. The phosphor state and the frame store
      // start empty, which is what a real set does after the power blinks. The
      // store is settled as boot settles it, or freeze and the loop bus track
      // program A until the page reloads.
      const succeed = (created: Engine, dead: Engine) => {
        // Configured before it goes live, so the first frame it presents is
        // already the user's look.
        carryOver(created, dead)
        wire(created)
        // Sources last: they write through engineRef, which `wire` just
        // moved. The modulation bay needs nothing here — it lives in React
        // and its effect re-pushes on the new engine's identity.
        restoreSlot(slotA, lastSrc.current.a)
        restoreSlot(slotB, lastSrc.current.b)
        // The elements played straight through the device loss, so the cues
        // are still valid and only the fresh pump needs telling.
        created.setVideoRegion(cueRegion(cueRef.current.a))
        created.setVideoRegionB(cueRegion(cueRef.current.b))
        created.settleFreeze()
      }

      // A device is cheap (0004), so the only thing that refuses one is a tab
      // already living on borrowed frames, reachable only after
      // `?gpudestroy=1`. How many devices this page has built is deliberately
      // not part of the question: a card that suspends under a hidden tab
      // rebuilds once per alt-tab, and every one of those works.
      const declines = (fault: GpuFault | null, spend: () => void) => {
        if (!outOfGpuBudget()) return false
        declineDevice(
          fault === null
            ? `This tab has destroyed ${gpuReleases()} WebGPU device${gpuReleases() === 1 ? '' : 's'} that had been presenting. That stops the browser giving this tab animation frames — nothing drawn reaches the screen, and reloading lands in the same place. Open this URL in a new tab: it starts clean and on the same board.`
            : `${fault === 'hung' ? 'The GPU stopped completing work' : 'The GPU device was lost'}, and replacing it needs another WebGPU device — but this tab has already destroyed ${gpuReleases()} that had been presenting, which is what stops a browser painting a tab at all. Rather than spend a device on a tab the browser may already have given up on, this session stops here. Open this URL in a new tab instead: it starts clean, on the board you have now.`,
          spend,
        )
        return true
      }

      const unsupervise = superviseEngine(canvas, {
        adopt: (created, dead) =>
          dead === null ? boot(created) : succeed(created, dead),
        onRebuilding: setRebuilding,
        onFrozen: setFrozen,
        onFatal: setFatal,
        report: reportError,
        ranges: SLIDER_BY_KEY,
        declines,
      })

      return () => {
        ro.disconnect()
        stopVideo()
        stopVideoB()
        unsupervise()
        engineRef.current = null
      }
    }
    // Mount-once: creates the single engine and reads URL params. selectOn is
    // stable enough for the one-shot ?src=/?srcb=webcam path; re-running on its
    // identity would tear down and rebuild the engine.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])

  return {
    canvasRef,
    engineRef,
    engine,
    fatal,
    frozen,
    rebuilding,
    // What this tab has spent on GPU devices, for the stage notice. The count
    // rides along with the verdict because the number is the argument: "five
    // devices" is a reason to move tabs, "at risk" is a mood.
    budget,
    error,
    // The banner is the one place an async failure surfaces (see format.ts), so
    // the setter goes out with it: the paths that can fail outside the engine —
    // a refused clipboard write, for one — have nowhere else to say so.
    setError,
    statsStore,
    res,
    renderScale,
    setScale,
    tap,
    changeTap,
    // The two input slots, each whole (ui/slotView.ts). Everything that used to
    // be a `…A`/`…B` pair on this object is inside one of these, so nothing
    // downstream pairs a value with a slot by hand any more.
    a: {
      key: 'a',
      tag: 'A',
      duration: transport.a.duration,
      readTime: () => readTime(videoRef.current),
      seek: t => seekOut('a', t),
      playing: live.a === 'clip' ? !transport.a.paused : null,
      togglePlay: () => togglePlayOn('a'),
      eject: sourceMode.a === EMPTY_ON.a ? null : () => ejectOn('a'),
      cue: cue.a,
      tapCue: () => tapCueOn('a'),
      retrigger: () => retriggerOn('a'),
      clearCue: () => clearCueOn('a'),
      moveCue: (edge, t) => moveCueOn('a', edge, t),
      settleCue: () => settleCueOn('a'),
      wrapCost: stall.a,
      mode: sourceMode.a,
      name: sourceName.a,
      select: m => selectOn('a', m),
      live: live.a,
      teletype: card.a,
      retype: p => retypeOn('a', p),
      loadTeletype: p => loadTeletypeOn('a', p),
      ytUrl: ytUrl.a,
      loadYouTube: (u, secs, onLoaded) => loadYouTubeOn('a', u, secs, onLoaded),
      srcUrl: srcUrl.a,
      imgUrl: imgUrl.a,
      loadUrl: u => loadUrlOn('a', u),
      pendingFile: pending.a === null ? '' : pending.a.name,
      reopenFile: reopenFileA,
      onFile: f => takeFileOn('a', f),
      speed: speed.a,
      changeSpeed: r => changeSpeed('a', r),
      pick: pick.a,
      feed: feeds.feeds.a,
      feedOn: feedShowing(feeds.feeds.a, sourceMode.a),
      advance: () => feeds.next('a'),
      back: () => feeds.back('a'),
      chooseTopic: (origin, t) => feeds.chooseTopic('a', origin, t),
      searchTopic: q => feeds.searchTopic('a', q),
      endFeed: () => feeds.endFeed('a'),
      retime: change => feeds.retime('a', change),
    } satisfies SlotView<SourceMode>,
    b: {
      key: 'b',
      tag: 'B',
      duration: transport.b.duration,
      readTime: () => readTime(videoBRef.current),
      seek: t => seekOut('b', t),
      playing: live.b === 'clip' ? !transport.b.paused : null,
      togglePlay: () => togglePlayOn('b'),
      eject: sourceMode.b === EMPTY_ON.b ? null : () => ejectOn('b'),
      cue: cue.b,
      tapCue: () => tapCueOn('b'),
      retrigger: () => retriggerOn('b'),
      clearCue: () => clearCueOn('b'),
      moveCue: (edge, t) => moveCueOn('b', edge, t),
      settleCue: () => settleCueOn('b'),
      wrapCost: stall.b,
      mode: sourceMode.b,
      name: sourceName.b,
      select: m => selectOn('b', m),
      live: live.b,
      teletype: card.b,
      retype: p => retypeOn('b', p),
      loadTeletype: p => loadTeletypeOn('b', p),
      ytUrl: ytUrl.b,
      loadYouTube: (u, secs, onLoaded) => loadYouTubeOn('b', u, secs, onLoaded),
      srcUrl: srcUrl.b,
      imgUrl: imgUrl.b,
      loadUrl: u => loadUrlOn('b', u),
      pendingFile: pending.b === null ? '' : pending.b.name,
      reopenFile: reopenFileB,
      onFile: f => takeFileOn('b', f),
      speed: speed.b,
      changeSpeed: r => changeSpeed('b', r),
      pick: pick.b,
      feed: feeds.feeds.b,
      feedOn: feedShowing(feeds.feeds.b, sourceMode.b),
      advance: () => feeds.next('b'),
      back: () => feeds.back('b'),
      chooseTopic: (origin, t) => feeds.chooseTopic('b', origin, t),
      searchTopic: q => feeds.searchTopic('b', q),
      endFeed: () => feeds.endFeed('b'),
      retime: change => feeds.retime('b', change),
    } satisfies SlotView<SourceBMode>,
    // Which source dialog is open, for which deck, and the two verbs that move
    // it (useSourcePrompt.ts). One object rather than five ask/setAsk pairs, and
    // the panel never closes one by hand: committing a source does it.
    prompt,
    videoDevices,
    webcamDeviceId,
    startWebcam,
    // The file pickers' refs, deliberately *not* inside the slot objects above.
    // Reading a ref off an object marks that whole object as ref-ish to the
    // React Compiler, and every later plain read of it during render then trips
    // "cannot access refs during render" — one error and the component loses all
    // its memoization. `eng.a` is read a dozen times while building the panel, so
    // it must stay a value the compiler can treat as one. Same reason App pulls
    // `engineRef` out in its first destructure.
    fileInputRef,
    fileInputBRef,
    // The one way into the engine from the clip shelf — everything else about
    // the library lives in useClipLibrary, which the engine has no business
    // knowing about (the File that comes back is the whole of the crossing).
    loadClip,
    // And the one way in from a *url*, which is what the shelf's fetched clips
    // hand over: the same fetch the dialog makes, minus the typing.
    loadYtUrl,
    // And the one way in from a *name*, which is what both the shelf's kept
    // rolls and the media browser hand over. Its second argument is which
    // picker entry the slot lands on, since the caption reopens whatever the
    // mode names and those two are different doors.
    showRef,
    // Start a slideshow over a list: the browser's results, or the shelf.
    startFeed: feeds.startFeed,
    rollAgain,
    // The apply a link gets, for a board that arrives after boot.
    showSession,
    // Resolves once neither deck is still fetching a source.
    settleSources,
    // Whether there is a pool to roll out of at all, which is not the same as
    // there being a pick up: a file taken off the shelf came out of a list, and a
    // list is not a pool. The palette row says so rather than going quiet, since
    // a row that does nothing has to admit it.
    rollable: isPoolMode(sourceMode.a) || isPoolMode(sourceMode.b),
    caption,
    changeCaption,
    bringWords,
    reverb,
    dry,
    soundOut,
    changeSoundOut,
    setVideoAudio,
    changeReverb,
    changeDry,
    applyVaporwave,
  }
}
