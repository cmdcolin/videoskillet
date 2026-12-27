// A colour camera with three tubes, pointed at the set. What it sees goes round
// as sound through bender's pedals and back on the set, so the picture feeds on
// itself.
//
// The patterns grow from the camera's faults. The tubes are not quite the same
// size, so an edge comes back with a coloured fringe, and on the next lap the
// fringe has one of its own. The iris opens on a dark set and shuts on a bright
// one, which keeps the loop from settling on black or on white. Each tube rounds
// off at the top and at the bottom, and all three hiss.

export interface Aim {
  // How large the set looks. Under 1 the camera has backed off, and the edges of
  // the set are in the picture.
  zoom: number
  // Degrees the camera is turned.
  turn: number
  // The detail circuit, which lifts whatever differs from its surroundings.
  detail: number
  // Degrees the colours go round on a lap, and how far they are turned up.
  hue: number
  colour: number
  negative: boolean
  // The right half of the picture is the left half in a mirror.
  mirror: boolean
}

const CONTRAST = 1.6
const HISS = 0.03
// How much larger the red tube's picture is than the green one's, and the green
// one's than the blue one's.
const MISMATCH = 0.015
// How quickly the iris follows the set, what a tube gives at the iris's level,
// and how far from there it can go.
const IRIS = 0.3
const REST = 0.46
const ROOM = 0.36
// How far off the detail circuit looks, in picture elements.
const REACH = 2

const TUBES = [0, 1, 2] as const
const RADIANS = Math.PI / 180

// Brightness, and the two colour signals a hue control turns.
const RED = 0.299
const GREEN = 0.587
const BLUE = 0.114
const U = 0.492
const V = 0.877

// `wide` by `high` picture elements fill a 4:3 screen.
export const createTubeCamera = (
  wide: number,
  high: number,
  random: () => number = Math.random,
) => {
  const midX = (wide - 1) / 2
  const midY = (high - 1) / 2
  // How wide one element is against its height.
  const aspect = ((4 / 3) * high) / wide
  const set = TUBES.map(() => new Float32Array(wide * high))
  const seen = TUBES.map(() => new Float32Array(wide * high))
  let level = REST

  // The set at a point between elements, and black past its edges.
  const at = (tube: Float32Array, x: number, y: number) => {
    if (x < 0 || y < 0 || x > wide - 1 || y > high - 1) return 0
    const left = Math.floor(x)
    const top = Math.floor(y)
    const right = Math.min(left + 1, wide - 1)
    const under = Math.min(top + 1, high - 1)
    const fx = x - left
    const fy = y - top
    const above =
      tube[top * wide + left]! * (1 - fx) + tube[top * wide + right]! * fx
    const below =
      tube[under * wide + left]! * (1 - fx) + tube[under * wide + right]! * fx
    return above * (1 - fy) + below * fy
  }

  const hiss = () => HISS * (random() - 0.5)
  const shoulder = (v: number) =>
    255 * (REST + ROOM * Math.tanh((v * CONTRAST) / ROOM))

  // What the camera makes of `rgba`, which is what the set shows.
  return (
    rgba: ArrayLike<number>,
    { zoom, turn, detail, hue, colour, negative, mirror }: Aim,
  ) => {
    let sum = 0
    for (const t of TUBES)
      for (let i = 0; i < wide * high; i++) {
        const v = rgba[i * 4 + t]! / 255
        set[t]![i] = v
        sum += v
      }
    level += IRIS * (sum / (3 * wide * high) - level)

    for (const t of TUBES) {
      const tube = set[t]!
      const size = zoom * (1 + MISMATCH * (1 - t))
      const cos = Math.cos(turn * RADIANS) / size
      const sin = Math.sin(turn * RADIANS) / size
      for (let row = 0; row < high; row++)
        for (let col = 0; col < wide; col++) {
          const across = (col - midX) * aspect
          const over = mirror ? -Math.abs(across) : across
          const down = row - midY
          const x = (over * cos + down * sin) / aspect + midX
          const y = down * cos - over * sin + midY
          const v = at(tube, x, y)
          const around =
            detail === 0
              ? v
              : (at(tube, x - REACH, y) +
                  at(tube, x + REACH, y) +
                  at(tube, x, y - REACH) +
                  at(tube, x, y + REACH)) /
                4
          seen[t]![row * wide + col] = v + detail * (v - around) - level
        }
    }

    const out = new Uint8ClampedArray(wide * high * 4).fill(255)
    const cos = Math.cos(hue * RADIANS) * colour
    const sin = Math.sin(hue * RADIANS) * colour
    for (let i = 0; i < wide * high; i++) {
      const r = seen[0]![i]!
      const b = seen[2]![i]!
      const bright = RED * r + GREEN * seen[1]![i]! + BLUE * b
      const u = (b - bright) * U
      const v = (r - bright) * V
      const y = (negative ? -bright : bright) + hiss()
      const red = y + (u * sin + v * cos + hiss()) / V
      const blue = y + (u * cos - v * sin + hiss()) / U
      out[i * 4] = shoulder(red)
      out[i * 4 + 1] = shoulder((y - RED * red - BLUE * blue) / GREEN)
      out[i * 4 + 2] = shoulder(blue)
    }
    return out
  }
}

// `share` of a picture over what the camera sees, as a mixer's fader has it.
export const mixIn = (
  seen: Uint8ClampedArray,
  picture: Uint8ClampedArray,
  share: number,
) => seen.map((v, i) => v + share * (picture[i]! - v))
