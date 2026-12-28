// A magnet held against the set, and what the shadow mask remembers of it.
//
// The beams cross the magnet's field on their way to the mask and are pushed
// at right angles to it. A pole held face on has a field that spreads outward
// over the glass, so the push runs round it and the picture twists. A magnet
// laid flat has a field along its length, so the picture is dragged one way.
// `crt_face.wgsl` holds the same field as `magnetField` and turns it into two
// errors: where the picture lands, and which phosphor each beam lands on.
//
// The mask is steel, and it stays magnetised where the field was strong. The
// grid here is that magnetisation, in the units of the magnet's own field. It
// lives on the CPU because the hand that moves the magnet does, and a cell is
// far wider than a pixel.

export const MASK_W = 64
export const MASK_H = 48

// Below this the stain is under a twentieth of a triad.
const CLEAN = 0.02
// How fast steel follows a field stronger than the one it holds, per frame.
const TAKES = 0.3
// How much of a cell's magnetisation settles to its neighbours' average while
// it is being written, which rounds the seam where two passes meet.
const SETTLES = 0.12
// A step that moves no cell further than this has settled.
const STILL = 1e-5
// How much of the magnetisation the coil takes off per frame at full current.
const WIPES = 0.16

// How far the coil's mains phase slips against the field rate each frame,
// cycles. Mains and field rate are a tenth of a hertz apart on a real NTSC set,
// which holds the shake still, and this rate is chosen by eye.
export const COIL_BEAT = 0.045

export interface Magnet {
  field: number
  x: number
  y: number
  reach: number
  side: number
  hold: number
  degauss: number
}

// The field at a point on the glass, as the push it gives the beams. A pole's
// push peaks at 1, half a reach from its centre.
export function magnetField(
  { x, y, reach, side }: Pick<Magnet, 'x' | 'y' | 'reach' | 'side'>,
  u: number,
  v: number,
): readonly [number, number] {
  const h = Math.max(reach, 0.02)
  const dx = ((u - x) * 4) / 3 / h
  const dy = (v - y) / h
  const r2 = 1 + dx * dx + dy * dy
  const fall = 1 / (r2 * r2 * Math.sqrt(r2))
  const pole = 3.5 * fall
  const px = -dy * pole
  const py = dx * pole
  const fx = 3 * dx * dy * fall
  const fy = (r2 - 3 * dx * dx) * fall
  return [px + (fx - px) * side, py + (fy - py) * side]
}

const same = (a: Magnet, b: Magnet) =>
  a.field === b.field &&
  a.x === b.x &&
  a.y === b.y &&
  a.reach === b.reach &&
  a.side === b.side &&
  a.hold === b.hold &&
  a.degauss === b.degauss

export class MaskField {
  readonly cells = new Float32Array(MASK_W * MASK_H * 2)
  private written = new Uint8Array(MASK_W * MASK_H)
  // Whether any cell holds enough to show.
  on = false
  // The magnet the mask has settled under. Holding it there changes nothing.
  private settled: Magnet | null = null

  // Steps the mask one frame and answers whether the cells changed.
  step(m: Magnet): boolean {
    const magnetises = m.field !== 0 && m.hold > 0
    if (this.on && m.field === 0 && m.hold <= 0) {
      this.cells.fill(0)
      this.on = false
      this.settled = null
      return true
    }
    const wipes = this.on && m.degauss > 0
    if (!magnetises && !wipes) return false
    if (this.settled !== null && same(this.settled, m)) return false
    const before = this.cells.slice()
    const keep = 1 - WIPES * Math.min(1, m.degauss)
    const share = m.field * m.hold
    let peak = 0
    for (let row = 0; row < MASK_H; row++) {
      const v = row / (MASK_H - 1)
      for (let col = 0; col < MASK_W; col++) {
        const at = (row * MASK_W + col) * 2
        let mx = this.cells[at]! * keep
        let my = this.cells[at + 1]! * keep
        if (magnetises) {
          const [fx, fy] = magnetField(m, col / (MASK_W - 1), v)
          const tx = fx * share
          const ty = fy * share
          // Steel already holding more than the field asks for keeps it.
          const takes = tx * tx + ty * ty > mx * mx + my * my
          this.written[row * MASK_W + col] = takes ? 1 : 0
          if (takes) {
            mx += TAKES * (tx - mx)
            my += TAKES * (ty - my)
          }
        }
        this.cells[at] = mx
        this.cells[at + 1] = my
        peak = Math.max(peak, Math.abs(mx), Math.abs(my))
      }
    }
    if (magnetises) this.settle()
    this.on = peak > CLEAN
    if (!this.on) this.cells.fill(0)
    const still = this.cells.every((v, i) => Math.abs(v - before[i]!) < STILL)
    this.settled = still ? { ...m } : null
    return true
  }

  private settle() {
    const c = this.cells
    const down = MASK_W * 2
    for (let row = 1; row < MASK_H - 1; row++)
      for (let col = 1; col < MASK_W - 1; col++) {
        const cell = row * MASK_W + col
        if (this.written[cell] === 0) continue
        for (let i = cell * 2; i < cell * 2 + 2; i++) {
          const mean = (c[i - 2]! + c[i + 2]! + c[i - down]! + c[i + down]!) / 4
          c[i] = c[i]! + SETTLES * (mean - c[i]!)
        }
      }
  }
}
