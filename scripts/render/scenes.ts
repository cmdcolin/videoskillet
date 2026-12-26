// A sequence of scenes for one render, read from a JSON list.
//
// The engine runs once from the first scene to the last, so trails, feedback
// loops and sync trouble carry from each scene into the next. This file checks
// the list and turns its lengths into frames; `render.ts` puts each scene up.

export interface Scene {
  // How long the scene holds. One of the two; beats need a tempo.
  seconds?: number
  beats?: number
  // Deck A, looped if the scene outlasts it. Left out, deck A keeps playing.
  clip?: string
  // Seconds into `clip` to start from.
  start?: number
  // Deck B: a path, or "none" to switch it off. Left out, it keeps playing.
  b?: string
  // The board. With neither a look nor a preset the board stays up, and `set`
  // changes only the controls it names.
  look?: string
  preset?: string
  set?: Record<string, number>
  // Routings, spelled as a link's `mod=`.
  mod?: string
  // How the scene arrives: "cut" (the default), "morph", or a fault by name.
  arrive?: string
  // How many seconds a morph takes, from the start of the scene.
  over?: number
}

export interface Cue {
  scene: Scene
  // The frame the scene starts on.
  at: number
  // The frame the fault that hides the cut starts on, or null without one.
  breakAt: number | null
}

const KINDS: Record<keyof Scene, 'number' | 'string' | 'object'> = {
  seconds: 'number',
  beats: 'number',
  clip: 'string',
  start: 'number',
  b: 'string',
  look: 'string',
  preset: 'string',
  set: 'object',
  mod: 'string',
  arrive: 'string',
  over: 'number',
}

function check(raw: unknown, name: string): Scene {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`${name} is not an object`)
  }
  for (const [key, value] of Object.entries(raw)) {
    if (!Object.hasOwn(KINDS, key)) {
      throw new Error(
        `${name} has no field named ${key}: use ${Object.keys(KINDS).join(', ')}`,
      )
    }
    const kind = KINDS[key as keyof Scene]
    if (typeof value !== kind || value === null || Array.isArray(value)) {
      throw new Error(`${name}: ${key} takes a ${kind}`)
    }
    if (typeof value === 'number' && !(value >= 0 && Number.isFinite(value))) {
      throw new Error(`${name}: ${key} cannot be ${value}`)
    }
  }
  return raw as Scene
}

// `leadOf` answers how many frames a named fault runs before its cut, or null
// for a name that is not a fault.
export function planScenes(
  raw: unknown,
  opts: {
    fps: number
    bpm: number | null
    leadOf: (fault: string) => number | null
  },
): { cues: Cue[]; frames: number } {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('the scenes file is not a list of scenes')
  }
  const cues: Cue[] = []
  // Lengths are summed in seconds and rounded once, so beats that are not whole
  // frames do not drift against the song.
  let seconds = 0
  let previous = 0
  for (const [i, item] of raw.entries()) {
    const name = `scene ${i + 1}`
    const scene = check(item, name)
    if ((scene.seconds === undefined) === (scene.beats === undefined)) {
      throw new Error(`${name} needs either seconds or beats`)
    }
    if (scene.beats !== undefined && opts.bpm === null) {
      throw new Error(`${name} is counted in beats, so the render needs --bpm`)
    }
    if (scene.start !== undefined && scene.clip === undefined) {
      throw new Error(`${name} has a start and no clip`)
    }
    const at = Math.round(seconds * opts.fps)
    const arrive = scene.arrive ?? 'cut'
    let breakAt: number | null = null
    if (arrive !== 'cut' && arrive !== 'morph') {
      const lead = opts.leadOf(arrive)
      if (lead === null) {
        throw new Error(`${name} cannot arrive by ${arrive}`)
      }
      if (i === 0) {
        throw new Error('scene 1 has no scene before it to break, so it cuts')
      }
      if (at - lead < previous) {
        throw new Error(
          `scene ${i} is shorter than the ${arrive} that ends it, which needs ${(lead / opts.fps).toFixed(2)} seconds`,
        )
      }
      breakAt = at - lead
    }
    if (scene.over !== undefined && arrive !== 'morph') {
      throw new Error(`${name}: over is the length of a morph`)
    }
    seconds += scene.seconds ?? (scene.beats! * 60) / opts.bpm!
    if (Math.round(seconds * opts.fps) <= at) {
      throw new Error(`${name} is shorter than a frame`)
    }
    cues.push({ scene, at, breakAt })
    previous = at
  }
  return { cues, frames: Math.round(seconds * opts.fps) }
}
