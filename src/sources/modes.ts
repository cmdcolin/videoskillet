import { hasBridge } from './bridge'
import { CLIP_IDS, CLIPS } from './clips'
import { POOL_MODES } from './pools'

export const SOURCE_MODES = [
  'bars',
  'sweep',
  'tv static',
  'vhs static',
  'synth',
  'portrait',
  'cat',
  ...CLIP_IDS,
  ...POOL_MODES,
  'browse',
  'teletype',
  'file',
  'library',
  'url',
  'youtube',
  'webcam',
  'screen',
] as const
export const SOURCE_B_MODES = [
  'none',
  'bars',
  'sweep',
  'tv static',
  'vhs static',
  'synth',
  'portrait',
  'cat',
  ...CLIP_IDS,
  ...POOL_MODES,
  'browse',
  'teletype',
  'file',
  'library',
  'url',
  'youtube',
  'webcam',
  'screen',
] as const
export type SourceMode = (typeof SOURCE_MODES)[number]
export type SourceBMode = (typeof SOURCE_B_MODES)[number]

// A mode both decks offer: everything except B's `none`. The two lists above
// stay the source of truth — this is their intersection, so moving an entry into
// or out of one of them moves this with it rather than leaving a third list to
// keep in step.
//
// It is what lets a source path take the deck as an argument instead of being
// written out twice. A path that names a mode only one deck has cannot use it,
// which is the right answer: `none` really is B's alone, since B is the deck
// that can be off.
export type SharedMode = SourceMode & SourceBMode

export const HOME_SOURCE: { a: SourceMode; b: SourceBMode } = {
  a: 'portrait',
  b: 'bars',
}

// Full labels shown inside the dropdowns so each option explains what it is.
export const SOURCE_DESC: Record<SourceMode | SourceBMode, string> = {
  none: 'Off — no second source',
  bars: 'Color bars — SMPTE test pattern',
  sweep: 'Sweep — frequency zone plate',
  'tv static': 'TV static — no-signal broadcast snow',
  'vhs static': 'VHS static — blank-tape noise',
  synth: 'Video synth — oscillators patched into the input',
  portrait: 'Runway portrait — the photo on the preset tiles',
  cat: 'Tama station master — bundled photo, no file to pick',
  'clip-test': CLIPS['clip-test'].label,
  'wiki-random':
    'Random Commons — found photos, statuary, time-lapse; a new one each pick',
  'ia-random':
    'Random archive.org — tape idents, ads, industrial film; downloads first',
  browse: 'Browse… — search both, and see the results before you take one',
  teletype: 'Teletype… — type your own text card',
  file: 'File… — open an image or video',
  library: 'Clips… — your own shelf, kept between sessions',
  url: 'Video file URL… — play an .mp4 or .webm straight from its address',
  youtube: 'Video URL… — fetch any yt-dlp site',
  webcam: 'Webcam / USB device — camera or RCA capture',
  screen: 'Screen / window… — share a window or a tab',
}

// What kind of thing a source is, so the picker can band the list by what an
// option costs to take: generators that switch instantly, media that ships with
// the app, pools that fetch something different every pick, entries that open a
// file dialog or a URL box first, and devices the browser has to be asked for.
//
// A Record, so every mode must name its kind or this fails to compile and a
// source added to SOURCE_MODES cannot land in whichever band happened to be
// last (controls.test.ts holds the same line for a control's `place`).
export type SourceKind =
  | 'off'
  | 'pattern'
  | 'bundled'
  | 'pool'
  | 'yours'
  | 'live'

export const SOURCE_KIND: Record<SourceMode | SourceBMode, SourceKind> = {
  none: 'off',
  bars: 'pattern',
  sweep: 'pattern',
  'tv static': 'pattern',
  'vhs static': 'pattern',
  synth: 'pattern',
  portrait: 'bundled',
  cat: 'bundled',
  'clip-test': 'bundled',
  'wiki-random': 'pool',
  'ia-random': 'pool',
  browse: 'pool',
  teletype: 'yours',
  file: 'yours',
  library: 'yours',
  url: 'yours',
  youtube: 'yours',
  webcam: 'live',
  screen: 'live',
}

// Whether a source can be had back with one pick from the list, so replacing it
// loses nothing.
export const easyToRestore = (mode: SourceMode | SourceBMode) =>
  ['off', 'pattern', 'bundled'].includes(SOURCE_KIND[mode])

// The band headings, in the order a picker offers them. 'off' is deliberately
// unlabelled: B's "Off" is one entry and a heading over it would be a row of
// chrome introducing a single word. The rest say what the band *costs* as much as
// what it holds — "opens a picker" is the distinction the `…` suffix was carrying
// alone, one option at a time, where it could only be noticed by someone already
// reading that line.
export const SOURCE_KIND_LABEL: Record<SourceKind, string | null> = {
  off: null,
  pattern: 'Generated — switches instantly',
  bundled: 'Bundled with the app',
  // The heading warns that this band fetches: an option here hands back a
  // different file on every pick, so its name cannot say what arrives. The
  // curated pools are the browser's preset buttons, and the ★ beside the caption
  // puts a roll on the clip shelf with your own footage.
  pool: 'Public archives — fetched live, a different file each time',
  yours: 'Your own — opens a picker',
  live: 'Live — asks the browser',
}

// One line per band for the docs, where the picker's own entries are the wrong
// grain: which cartoon ships is something you read in the picker while picking,
// and a page that names each one is listing its media as if the titles were
// features. A Record, so a kind added above fails to compile without a summary
// (modes.test.ts holds the same line).
export const SOURCE_KIND_DOC: Record<SourceKind, string | null> = {
  off: null,
  pattern:
    'colour bars, a frequency sweep, broadcast snow, blank-tape noise, a video synth',
  bundled:
    'two still photos, a test pattern and two public-domain cartoon excerpts. Deck A opens on the runway portrait that the preset tiles show',
  pool: 'a random file from Wikimedia Commons or archive.org, or a search across both',
  yours:
    'an image or video file, a typed text card, a video URL, your own clip shelf',
  live: 'a webcam or USB capture device, or a shared window or tab',
}

export const SOURCE_KIND_ORDER: readonly SourceKind[] = [
  'off',
  'pattern',
  'bundled',
  'pool',
  'yours',
  'live',
]

// Options for a picker, banded by kind. Built from the mode list the caller is
// allowed to offer (B adds "Off", and the production build drops YouTube), so a
// band with nothing left in it simply does not appear.
export function sourceOptions<T extends SourceMode | SourceBMode>(
  modes: readonly T[],
): { value: T; label: string; group: string | null }[] {
  return SOURCE_KIND_ORDER.flatMap(kind =>
    modes
      .filter(m => SOURCE_KIND[m] === kind)
      .map(m => ({
        value: m,
        label: SOURCE_DESC[m],
        group: SOURCE_KIND_LABEL[kind],
      })),
  )
}

// The two lists minus the one source that needs a program on the machine: the
// video-URL option is fetched by yt-dlp behind a `/yt` endpoint, and a page on
// a CDN has nothing behind it to run. Named and exported because two things
// want it and neither is a picker — the docs generator, which describes what a
// visitor to the website gets, and the test that holds the two in step.
export const SHIPPED_MODES = SOURCE_MODES.filter(m => m !== 'youtube')
export const SHIPPED_B_MODES = SOURCE_B_MODES.filter(m => m !== 'youtube')

// Mobile browsers have no screen capture. Chrome on Android leaves
// `getDisplayMedia` off `navigator.mediaDevices` altogether, and an insecure
// page has no `mediaDevices` at all.
export const canShareScreen = (
  devices: { getDisplayMedia?: unknown } | undefined,
) => typeof devices?.getDisplayMedia === 'function'

// `offeredModes` keeps the modes this browser can open, out of the ones the
// server offers.
export const offeredModes = <T extends SourceMode | SourceBMode>(
  modes: readonly T[],
  screen: boolean,
): T[] => modes.filter(m => screen || m !== 'screen')

export const SCREEN_SHARE = canShareScreen(
  typeof navigator === 'undefined' ? undefined : navigator.mediaDevices,
)

// The two pickers' option lists, built once. Here rather than beside the
// component that draws them because they are a fact about the mode lists above
// — including the subtractions. The server decides the first: `videoskillet
// serve` and the dev server both mount the bridge and both say so in the
// document, so the video-URL option appears under either and nowhere else
// (`bridge.ts`). The browser decides the second, through `canShareScreen`.
const A_MODES = offeredModes(
  hasBridge('ytdlp') ? SOURCE_MODES : SHIPPED_MODES,
  SCREEN_SHARE,
)
const B_MODES = offeredModes(
  hasBridge('ytdlp') ? SOURCE_B_MODES : SHIPPED_B_MODES,
  SCREEN_SHARE,
)
export const A_OPTIONS = sourceOptions(A_MODES)
export const B_OPTIONS = sourceOptions(B_MODES)
