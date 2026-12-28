// The lab for a script running in the page, beside `window.vf`: an agent or a
// console reads what is on screen and plays it. Each experiment's settings
// live in the hash, so `apply` takes the same links the address bar shows.
// An experiment that has more to say registers its own verbs while it is on
// screen, as the pin matrix does under `pins`.

import { checkStory } from './checkStory'
import { HITS } from './hits'

import type { PictureReading } from '../agent/picture'
import type { FoundControl, Running } from '../agent/verbs'
import type { Controls, ControlWrite } from '../core/controls'
import type { SongScore } from '../core/signal/songscore'
import type { Drum } from './bender'
import type { Watch } from './watch'

export interface PinsApi {
  describe: () => {
    sources: { slug: string; name: string; rate: [number, number] | null }[]
    knobs: { slug: string; name: string }[]
    pins: string[]
    rates: Record<string, number>
    depth: number
    // The patch whose rig settings are on over the board's own, if any.
    rig: string | null
    // The scene a patch with scenes has moved on to, or null on its own board.
    scene: string | null
  }
  set: (pins: readonly string[]) => void
  // Boards of pins that go in together. A patch on the kick starts the fast
  // techno when no sound is playing.
  patches: () => {
    slug: string
    name: string
    pins: string[]
    rig?: Partial<Controls>
  }[]
  patch: (slug: string) => void
  toggle: (pin: string) => void
  rate: (source: string, hz: number) => void
  depth: (depth: number) => void
  strike: () => void
  auto: (on: boolean) => void
  // Jumps the picture back on a voice of the loop: `steps` sixteenths back,
  // played `repeats` times, backwards with `reverse`. `null` turns it off.
  rewind: (
    voice: 'kick' | 'backbeat' | 'hat' | null,
    steps?: number,
    opts?: { repeats?: number; reverse?: boolean },
  ) => void
}

// The step sequencer, which writes the Steps loop. Steps count from 1 to 16
// and each voice's bar repeats for the loop's four bars.
export interface StepsApi {
  describe: () => {
    bpm: number
    playing: boolean
    pattern: Record<string, number[]>
  }
  set: (voice: string, steps: readonly number[]) => void
  toggle: (voice: string, step: number) => void
  reset: () => void
  play: () => void
}

// The experiment that runs bender's engine, while it is open. The pad goes from
// 0 to 1 each way and bends the sound and the picture together.
export interface BenderApi {
  describe: () => {
    tunes: {
      slug: string
      name: string
      across: string
      up: string
      picture: string
    }[]
    tune: string
    pad: { x: number; y: number }
    playing: boolean
    // Opens the board as it stands in bender itself.
    link: string
  }
  play: (tune?: string) => void
  stop: () => void
  pad: (x: number, y: number) => void
  strike: (drum: Drum) => void
}

// The experiment that plays the picture on A as a sound through bender's
// pedals, while it is open. A pad goes from 0 to 1 each way.
export interface PedalsApi {
  describe: () => {
    pedals: {
      id: string
      name: string
      kind: string
      across: readonly [low: string, high: string]
      up: readonly [low: string, high: string]
      on: boolean
      pad: { x: number; y: number }
    }[]
    playing: boolean
    // Opens the pedals as they stand in bender itself, with a beat on them.
    link: string
  }
  play: () => void
  stop: () => void
  // Puts a pedal on or off, or the other way to how it is.
  stomp: (id: string, on?: boolean) => void
  // Moves a pedal's pad, and puts the pedal on.
  pad: (id: string, x: number, y: number) => void
  strike: (drum: Drum) => void
  // On the tape loop, puts the picture on the tape again from the start. On
  // No-input television, starts again from a black set.
  take?: () => void
}

export interface LabState {
  story: string
  // Every control off stock.
  controls: Partial<Controls>
  // Every routing the engine is running, a pin's and a script's.
  motion: Running[]
  // The pin matrix while it is open.
  pins: {
    in: string[]
    rates: Record<string, number>
    depth: number
    rig: string | null
    scene: string | null
  } | null
  sound: { playing: string | null; level: number; hit: number }
  canUndo: boolean
  link: string
}

// The verbs the app's `window.vfBoard` has too. The lab fetches the control
// table when one is first called, so each answers with a promise.
export interface LabVerbs {
  find: (words: string, limit?: number) => Promise<{ controls: FoundControl[] }>
  state: () => Promise<LabState>
  measure: (seconds?: number) => Promise<PictureReading>
  set: (
    patch: Readonly<Record<string, number | string>>,
  ) => Promise<ControlWrite & { problems: string[] }>
  route: (
    patch: Readonly<
      Record<string, { source: string; rateHz?: number; depth?: number } | null>
    >,
  ) => Promise<{ motion: Running[]; problems: string[] }>
  // Takes back the last `set` or `route`.
  undo: () => Promise<{ undone: boolean; state: LabState }>
}

export interface LabApi extends Partial<LabVerbs> {
  stories: () => { id: string; name: string }[]
  story: () => string
  read: () => string
  apply: (link: string) => void
  help: () => string
  watch?: () => Watch
  // Puts a video from a link on the set, from a host that lets this page
  // read it.
  show?: (url: string) => void
  // One-shot hits that knock the set once and let it settle, on any
  // experiment.
  hits: () => { slug: string; name: string }[]
  hit?: (slug: string) => void
  pins?: PinsApi
  steps?: StepsApi
  bender?: BenderApi
  pedals?: PedalsApi
  // Plays a song from a link and plays the picture from its score, as the
  // lab's own loops are played. With no score, the lab works one out from the
  // sound. Resolves to the score, or null for a song with no steady beat.
  play?: (url: string, score?: SongScore) => Promise<SongScore | null>
}

declare global {
  interface Window {
    vfLab?: LabApi
  }
}

const HELP = `window.vfLab plays the videoskillet lab. Await every call.
- find('tape tear') searches the controls by plain words. state() is what is on now: the experiment, every control off stock, every routing, the pins, the sound and the link. set({ tbStickNs: 4000 }) moves controls, route({ tbStickNs: { source: 'hit', depth: 0.5 } }) drives one and null pulls it, and undo() takes back the last set or route. Each says in \`problems\` what did not land and names the nearest valid choice. The app's window.vfBoard has the same verbs.
- measure(5) watches the picture on the set for 5 seconds and says whether it is black, grey, still or moving, and how many of the kicks moved it.
- stories() lists the experiments; story() names the one on screen, or '' on the lab's home page, a wall of pictures where only stories(), hits(), apply() and help() answer. apply('#story=feedback') opens an experiment from there.
- apply('#story=stack&preset=eaten') opens several circuits at once over a keyed dancer. on= in its address lists the circuits that are on, each with settings of its own, as in apply('#on=ghosts;camera=fbRotateDeg:9;magnet=magPull:0.2'), and read() shows them.
- read() returns the address of what is on screen; apply(link) opens one. A link with story= replaces the address; a link without it changes only the settings it names, such as apply('#depth=0.6'). Every experiment opens on a board of its own, so what set() and route() put in goes when you open another. To run several effects together, use story=stack, or set() them on one experiment.
- show(url) puts a video from a link on the set, as vurl= in the address does.
- watch() returns what is on the set right now: the clip's brightness and motion (0 to 1), seconds since it cut, and the sound's level and hit. Poll it a few times a second to react to the picture and the music.
- apply('#story=chromakey&spin=colours') keys a dancer and turns the colour wheel by itself: spin is still, colours, kick (each kick of the sound that is playing turns the colours and records a ghost), round, rock or fan, and speed goes from 0.25 to 4.
- apply('#story=feedback&cycle.echo-joystick=1&cycle.spin-and-zoom-joystick=1') sends joysticks round by themselves, and each kick of the sound that is playing throws them on. The name after cycle. is the control's own: aria-label="Cycle on the Echo joystick". A thing dragged over the picture is cycle.place, on magnet, chromakey and stack. cycle.presets=1, on feedback, torn, pulledtape, dish, magnet and pinchfont, goes from preset to preset, on the downbeat of every second bar while a sound plays.
- apply('#story=pinchfont&caption=GOOD EVENING. HERE IS THE NEWS.&scroll=roll&size=6') letters words over a portrait: scroll is roll, crawl or still, size goes from 3 to 10, and the words take up to 600 characters. cut=windows makes the letters holes in a black screen, trail=2.5 leaves them behind for that many seconds, and show-on=drawing puts up the block drawing in drawing=.
- apply('#story=pulledtape&pull=chunks&slip=kick&tint=0.3') pulls a tape past its heads, so a portrait comes apart into strips: pull is curls, wander, chunks, threads or tinted, slip=kick keeps them still until a kick in the sound, tint is the share of them in a wrong colour, and whole is how far down the picture the part that stays whole sits, from 0 to 1.
- hits() lists one-shot hits, and hit('punch') plays one over whatever is on screen: the set is knocked once and settles back in a second or two. Land one on a cut or a beat.
- vfLab.steps writes the Steps loop, a bar of sixteenths for each of kick, clap, hat and acid that repeats for four bars: describe(), set('kick', [1, 5, 9, 13]), toggle('clap', 5), reset(), and play(). A change is heard about a step later, and set and toggle start the Steps loop. The kick strikes the picture like the lab's loops do, and the clap is the backbeat, or the hat in a bar with no clap. The grid sits on the pin matrix, and beat= in the address carries the pattern.
- apply('#story=bender') opens bender, the lab's sibling synth, and vfLab.bender plays it there: describe() lists its tunes and what each does to the picture, play('tornacid') starts one, pad(0.6, 0.4) bends the sound and the picture together from 0 to 1 each way, strike('kick') hits a drum by hand, and stop(). Every drum it plays strikes the picture, and the picture's supply runs off the same batteries as the sound.
- apply('#story=pedals') plays the picture itself as a sound, puts it through the pedals of bender, the lab's sibling synth, and draws the picture again from what comes out. vfLab.pedals works it: describe() lists the pedals, which are on and where each pad stands, play() starts the picture, stomp('boing') puts a pedal on or off and stomp('boing', true) only on, pad('boing', 0.8, 0.4) moves its pad from 0 to 1 each way and puts it on, strike('kick') or strike('clap') hits a drum that shows across the picture, and stop() puts the picture itself back. Several pedals can be on at once.
- apply('#story=tapeloop') puts one frame of the picture on a tape loop and records what comes out of the pedals back over it, so every lap, a second and a half long, wears it down further. vfLab.pedals works it as above, with pedals of its own, and take() puts the picture on the tape again from the start. A drum struck stays on the tape.
- apply('#story=noinput') points a camera at the set and sends what it sees round again as sound, through the pedals, four or five times a second, so a pattern grows from nothing. vfLab.pedals works it as above, and take() starts it again from black. The camera is in the address, each from 0 to 1: apply('#aim=0.17,0.55') turns it from upright to upside down and moves it from far off to close in, wire=0.5,0.8 sharpens it and turns its colours, negative=1 and mirror=1 switch those on, and leak=0.4 lets the picture on A in.
- play(url, score) plays a song from a link, from a host that lets this page read it, and plays the picture from the song's score as the lab plays its own loops: every kick strikes the picture at full strength, and the backbeat, hats, bars, phrases and notes reach the pins. The score is { bpm, start, steps, kick, backbeat, hat, notes }: start is the second the first sixteenth falls on, steps is the song's length in sixteenths, kick, backbeat and hat list the sixteenths, counted from 0, that each voice plays, and notes gives each sixteenth's note in semitones, or null. A score with no backbeat takes the offbeat hats. A score may also have swing, four numbers that say how many seconds late each of a beat's sixteenths plays, or early when below 0, and stretches, a list of { from, to, score } for the parts of a song with a tempo of their own: between those seconds the part's score plays in place of the song's, and its start counts from the start of the song. Leave the score out, as in play(url), and the lab works it out from the sound, in a few seconds for most songs and longer for one that changes tempo: it resolves to the score, so a script can plan the picture from the song's bars, or to null for a song with no steady beat, which plays from the live detector. A file dropped on the page is scored the same way. apply('#story=audioglitch&patch=song') plays the whole set from the song's parts: each kick knocks the picture, a break opens a camera loop until the kick comes back and clears it, and the look changes every eight bars.
- route() takes sine, triangle, turn, walk, smooth, hold and lorenz, which run at rateHz, and turn at depth 1 takes a hue round and round; hit, level, climb and note, which follow the sound; and trig, pull and ring, which wait for vf.fireMod(). Your routings are listed on the pin matrix, stay in while pins change, and come out when a patch goes in or on Pull all pins. window.vf is the engine underneath, with vf.getControls(), vf.getModSlots() and vf.setModSlots().
- On the pin matrix, vfLab.pins plays the board without reopening it: describe(), set(['walk-camera', 'chaos-turn']), toggle('hold-field'), rate('walk', 1.5), depth(0.8), strike(), and auto(true) to let the board play by itself.
- vfLab.pins.patches() lists boards of pins that go in together, and patch('overload') puts one in. A patch on the kick or the climb follows the beat, and starts the Fast techno loop when no sound is playing. The lab plays its own loops from their score, so the kick lands at full strength on every kick, the clap or snare strikes the envelope and the ring, and the climb builds over two bars and drops on the downbeat. The 'copies' and 'ribbon' patches also put a gymnast's clip on input B. A patch such as 'zebra' also carries a rig, settings that stay on until another patch goes in, and describe().rig names it. 'burst' plays the Song, a 20-bar loop with an intro, a build, two drops and a break, and moves through eleven boards on the song's bars. Every kick punches the picture in, and describe().scene names the board that is in.
- vfLab.pins.rewind('kick', 2) jumps the picture two sixteenths back on every kick of a loop played from its score and plays on from there, while the clip and the sound run on underneath. The voice is 'kick', 'backbeat' or 'hat', the steps reach back up to two seconds, rewind('backbeat', 1, { repeats: 4 }) stutters one sixteenth four times, { reverse: true } plays the stretch backwards, and rewind(null) turns it off.`

// Merges a link's settings into the address, or replaces the address when the
// link names an experiment.
export const linkedHash = (current: string, link: string) => {
  const asked = new URLSearchParams(
    link.replace(/^.*?#/, '').replace(/^\?/, ''),
  )
  if (asked.has('story')) return `#${asked}`
  const params = new URLSearchParams(current.replace(/^#/, ''))
  for (const [k, v] of asked) params.set(k, v)
  return `#${params}`
}

export const labApi: LabApi = {
  stories: () => [],
  story: () => new URLSearchParams(location.hash.slice(1)).get('story') ?? '',
  read: () => location.href,
  apply: link => {
    checkStory(link, labApi.stories())
    location.hash = linkedHash(location.hash, link)
  },
  help: () => HELP,
  hits: () => HITS.map(({ slug, name }) => ({ slug, name })),
}
