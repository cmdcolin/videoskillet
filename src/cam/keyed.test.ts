import { describe, expect, it } from 'vitest'

import { DEFAULT_CONTROLS } from '../core/controls'
import { coverFit43 } from '../core/gpu/sources'
import { loopSlice, mixerSlice } from '../ui/hueKey'
import {
  aimKey,
  backingOf,
  calibrated,
  chromaHue,
  keyOn,
  keysOnHue,
  sourcePoint,
} from './keyed'
import { CLEAN, boardOf } from './scene'
import { cropRect } from './zoom'

import type { Keyer } from './keyed'
import type { Scene } from './scene'

describe('chromaHue', () => {
  const mixer = mixerSlice(DEFAULT_CONTROLS)

  // The keyer's own reference points, from the comments beside its controls.
  it('puts the primaries where the encoder does', () => {
    expect(chromaHue(0, 1, 0, mixer)).toBeCloseTo(240.7, 0)
    expect(chromaHue(1, 0, 0, mixer)).toBeCloseTo(103.4, 0)
  })

  it('puts skin on the I axis', () => {
    const hue = chromaHue(0.87, 0.67, 0.53, mixer) ?? 0
    expect(Math.abs(hue - 123)).toBeLessThan(6)
  })

  it('has no hue for grey', () => {
    expect(chromaHue(0.5, 0.5, 0.5, mixer)).toBeNull()
  })

  it('has no hue for a colour too pale for the keyer it aims', () => {
    expect(chromaHue(0.6, 0.5, 0.5, mixer)).toBeNull()
    expect(chromaHue(0.6, 0.5, 0.5, loopSlice(DEFAULT_CONTROLS))).not.toBeNull()
  })
})

describe('aimKey', () => {
  const keyed = {
    ...DEFAULT_CONTROLS,
    cfbMix: 0.9,
    cfbKey: 1,
    cfbKeyAcceptDeg: 40,
    cfbKeyHueDeg: 103,
  }

  it('re-aims a hue keyer', () => {
    expect(keysOnHue(keyed)).toBe(true)
    expect(aimKey(keyed, 240.6).cfbKeyHueDeg).toBe(241)
  })

  it('leaves a luma keyer and a look with no loop alone', () => {
    const luma = { ...keyed, cfbKeyAcceptDeg: 0 }
    expect(aimKey(luma, 200)).toBe(luma)
    expect(aimKey(DEFAULT_CONTROLS, 200)).toBe(DEFAULT_CONTROLS)
  })
})

const aimed = (hue: number): Keyer => ({ by: 'colour', hue, backing: null })

describe('backingOf', () => {
  it('measures a backing as its chroma magnitude and its luma', () => {
    const green = backingOf(0, 1, 0)
    expect(green.luma).toBeCloseTo(0.587)
    expect(green.level).toBeCloseTo(Math.hypot(0.492 * 0.587, 0.877 * 0.587))
  })

  it('finds no backing in grey', () => {
    const grey = backingOf(0.5, 0.5, 0.5)
    expect(grey.level).toBeCloseTo(0)
    expect(grey.luma).toBeCloseTo(0.5)
  })
})

describe('calibrated', () => {
  it("sets the additive keyer a little under the tapped backing, after B's gain", () => {
    const flat = calibrated({ level: 0.4, luma: 0.5 }, 1)
    expect(flat.bKeyLevel).toBeCloseTo(0.32)
    expect(flat.bKeyBackY).toBeCloseTo(0.4)
    const gained = calibrated({ level: 0.4, luma: 0.5 }, 1.5)
    expect(gained.bKeyLevel).toBeCloseTo(0.48)
    expect(gained.bKeyBackY).toBeCloseTo(0.6)
  })
})

describe('keyOn', () => {
  it('keys B on the hue and fills from the loop bus', () => {
    const c = keyOn(DEFAULT_CONTROLS, {}, aimed(123.4))
    expect(c).toMatchObject({
      bGain: 1,
      bGenlock: 1,
      bKey: 1,
      bKeyHueDeg: 123,
      bKeyFill: 2,
      bKeyFillMixA: 0.15,
    })
  })

  it("moves the backing round by B's hue trim, as the keyer sees it", () => {
    const c = { ...DEFAULT_CONTROLS, bHueDeg: 150 }
    expect(keyOn(c, {}, aimed(241)).bKeyHueDeg).toBe(31)
    expect(keyOn({ ...c, bHueDeg: -150 }, {}, aimed(100)).bKeyHueDeg).toBe(310)
  })

  it('holds strobe hold odd, where the fade keeps the colour', () => {
    expect(keyOn(DEFAULT_CONTROLS, {}, aimed(0)).cfbHold % 2).toBe(1)
  })

  it('lets a knob turned by hand win over its settings', () => {
    const c = keyOn(
      DEFAULT_CONTROLS,
      { bKeyAcceptDeg: 20, cfbHold: 5 },
      aimed(0),
    )
    expect(c.bKeyAcceptDeg).toBe(20)
    expect(c.cfbHold).toBe(5)
  })

  it('keeps the comparator, with the additive keyer calibrated by the tap', () => {
    const c = keyOn(
      DEFAULT_CONTROLS,
      {},
      {
        by: 'colour',
        hue: 241,
        backing: { level: 0.4, luma: 0.5 },
      },
    )
    expect(c.bKeyAdditive).toBe(0)
    expect(c.bKeyLevel).toBeCloseTo(0.32)
    expect(c.bKeyBackY).toBeCloseTo(0.4)
  })

  it("calibrates against B's video gain as turned", () => {
    const keyer: Keyer = {
      by: 'colour',
      hue: 241,
      backing: { level: 0.4, luma: 0.5 },
    }
    const c = keyOn(
      { ...DEFAULT_CONTROLS, bVidGain: 1.2 },
      { bVidGain: 1.5 },
      keyer,
    )
    expect(c.bKeyLevel).toBeCloseTo(0.48)
    expect(c.bKeyBackY).toBeCloseTo(0.6)
  })

  it('leaves the calibration to the board when no tap measured a backing', () => {
    const c = keyOn(DEFAULT_CONTROLS, {}, aimed(241))
    expect(c.bKeyLevel).toBe(DEFAULT_CONTROLS.bKeyLevel)
    expect(c.bKeyBackY).toBe(DEFAULT_CONTROLS.bKeyBackY)
  })

  it('lets a calibration turned by hand win over the tap', () => {
    const c = keyOn(
      DEFAULT_CONTROLS,
      { bKeyAdditive: 1, bKeyLevel: 0.2 },
      { by: 'colour', hue: 241, backing: { level: 0.4, luma: 0.5 } },
    )
    expect(c.bKeyAdditive).toBe(1)
    expect(c.bKeyLevel).toBe(0.2)
    expect(c.bKeyBackY).toBeCloseTo(0.4)
  })

  it('holds the switches that make the mixer a keyer', () => {
    const c = keyOn(
      DEFAULT_CONTROLS,
      { bGain: 0.3, bKey: 0, pipMix: 1, bKeyHueDeg: 10 },
      aimed(200),
    )
    expect(c).toMatchObject({ bGain: 1, bKey: 1, pipMix: 0, bKeyHueDeg: 200 })
  })
  it('keys a person on the alpha of B, filled from the frame store', () => {
    const c = keyOn(DEFAULT_CONTROLS, { bKeyHueDeg: 10 }, { by: 'person' })
    expect(c).toMatchObject({ bKey: 1, bKeySource: 1, bKeyFill: 2 })
    expect(c.bKeyHueDeg).toBe(10)
  })

  it('cuts a person where the segmenter is sure, unless a knob says otherwise', () => {
    const person = { by: 'person' } as const
    expect(keyOn(DEFAULT_CONTROLS, {}, person)).toMatchObject({
      bKeyClip: 0.3,
      bKeySoft: 0.02,
    })
    expect(keyOn(DEFAULT_CONTROLS, { bKeyClip: 0.1 }, person).bKeyClip).toBe(
      0.1,
    )
  })

  it('keeps the colour key on the chroma slice', () => {
    expect(keyOn(DEFAULT_CONTROLS, {}, aimed(241)).bKeySource).toBe(0)
  })
})

describe('a scene with the keyer on', () => {
  const scene: Scene = {
    ...CLEAN,
    look: null,
    mix: { mode: 'wipe', fader: 0.3 },
    keyer: { by: 'colour', hue: 241, backing: backingOf(0.1, 0.8, 0.2) },
  }

  it('sets the mixer over whatever mode it was in', () => {
    const c = boardOf(scene, 1).controls
    expect(c).toMatchObject({ bKey: 1, bGain: 1, wipeMode: 0, bKeyHueDeg: 241 })
  })

  it('calibrates the additive keyer to the backing the tap measured', () => {
    const c = boardOf(scene, 1).controls
    expect(c.bKeyLevel).toBeCloseTo(0.8 * backingOf(0.1, 0.8, 0.2).level)
    expect(c.bKeyBackY).toBeCloseTo(0.8 * backingOf(0.1, 0.8, 0.2).luma)
  })

  it('leaves the mixer to its mode once off', () => {
    const c = boardOf({ ...scene, keyer: null }, 1).controls
    expect(c).toMatchObject({ bKey: 0, wipeMode: 1 })
  })
})

describe('sourcePoint', () => {
  const frame = { width: 400, height: 300 }

  it('crops the long side of a wider camera', () => {
    const p = sourcePoint({ x: 0, y: 0.5 }, frame, {
      width: 1600,
      height: 900,
      mirror: false,
    })
    expect(p.x).toBeCloseTo(0.5 - 0.5 * (4 / 3 / (16 / 9)))
    expect(p.y).toBe(0.5)
  })

  it('pulls a point toward the middle of a cropped camera', () => {
    const p = sourcePoint({ x: 0, y: 1 }, frame, {
      width: 640,
      height: 480,
      mirror: false,
      crop: 2,
    })
    expect(p.x).toBeCloseTo(0.25)
    expect(p.y).toBeCloseTo(0.75)
  })

  it('reads a mirrored camera from the other side', () => {
    const p = sourcePoint({ x: 0.2, y: 0.3 }, frame, {
      width: 640,
      height: 480,
      mirror: true,
    })
    expect(p.x).toBeCloseTo(0.8)
    expect(p.y).toBeCloseTo(0.3)
  })

  it('maps a tall camera on a turned set straight through', () => {
    const p = sourcePoint(
      { x: 0.25, y: 0.75 },
      { width: 300, height: 400 },
      { width: 480, height: 640, mirror: false },
    )
    expect(p.x).toBeCloseTo(0.25)
    expect(p.y).toBeCloseTo(0.75)
  })
})

// Where a point on the camera's frame shows on the picture when the relay puts
// that camera on B: the relay draws the zoom's crop of the frame across its
// whole canvas, and the engine cover-fits the canvas into the 4:3 raster.
function onB(
  p: { x: number; y: number },
  cam: { width: number; height: number; crop: number },
) {
  const { width: w, height: h } = cam
  const [sx, sy, sw, sh] = cropRect(w, h, cam.crop)
  const cx = ((p.x * w - sx) / sw) * w
  const cy = ((p.y * h - sy) / sh) * h
  const [fx, fy, fw, fh] = coverFit43(w, h)
  return { x: (cx - fx) / fw, y: (cy - fy) / fh }
}

describe('a tap on a zoomed colour key', () => {
  const view = { width: 400, height: 300 }

  it('reads the camera where B shows it', () => {
    for (const [width, height] of [
      [640, 480],
      [1280, 720],
    ] as const)
      for (const crop of [1, 1.5, 3])
        for (const at of [
          { x: 0.1, y: 0.2 },
          { x: 0.5, y: 0.5 },
          { x: 0.9, y: 0.7 },
        ]) {
          const p = sourcePoint(at, view, {
            width,
            height,
            mirror: false,
            crop,
          })
          const shown = onB(p, { width, height, crop })
          expect(shown.x).toBeCloseTo(at.x)
          expect(shown.y).toBeCloseTo(at.y)
        }
  })
})
