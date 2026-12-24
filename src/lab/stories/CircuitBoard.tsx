import styles from '../lab.module.css'

import type { PadPoint } from '../XYPad'

export const BOARD = { w: 320, h: 220 }

// The metal frame the board is bolted to, which is the set's ground, and the
// screw on it that holds the far end of the wire.
const CHASSIS = 34
export const VIEW = { w: BOARD.w, h: BOARD.h + CHASSIS }
const SCREW = { x: 160, y: BOARD.h + CHASSIS / 2 }

// Where each circuit has a bare point on the board, in the order the engine
// numbers its contact points (core/signal/clip.ts). The engine's fifth, the
// video output, only turns the colour up, so the board leaves it out.
export const PINS = [
  { slug: 'sync', name: 'sync', x: 62, y: 70 },
  {
    slug: 'vertical',
    name: 'vertical',
    x: 74,
    y: 164,
  },
  {
    slug: 'supply',
    name: 'high voltage',
    x: 256,
    y: 156,
  },
  {
    slug: 'chroma',
    name: 'colour',
    x: 160,
    y: 104,
  },
] as const

const LEGS = [0, 1, 2, 3, 4]

// A chip in its socket, with a row of legs down each long side.
function Chip({ x, y, w }: { x: number; y: number; w: number }) {
  return (
    <g>
      {LEGS.map(i => {
        const at = x + 5 + (i * (w - 10)) / (LEGS.length - 1)
        return (
          <path
            key={i}
            d={`M${at} ${y - 4}v28`}
            className={styles.boardMetal}
            strokeWidth="2.4"
          />
        )
      })}
      <rect
        x={x}
        y={y}
        width={w}
        height="20"
        rx="1.5"
        className={styles.boardChip}
      />
      <circle cx={x + 5} cy={y + 10} r="1.8" className={styles.boardDimple} />
    </g>
  )
}

// A resistor lying between its two leads.
function Resistor({
  x,
  y,
  bands,
}: {
  x: number
  y: number
  bands: readonly string[]
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-15 0h30" className={styles.boardMetal} strokeWidth="1.4" />
      <rect x="-9" y="-3.6" width="18" height="7.2" rx="3" fill="#b99a6b" />
      {bands.map((fill, i) => (
        <rect
          key={fill}
          x={-6 + i * 4}
          y="-3.6"
          width="1.8"
          height="7.2"
          fill={fill}
        />
      ))}
    </g>
  )
}

function Can({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="#24303d" stroke="#10161d" />
      <circle cx={x} cy={y} r={r * 0.72} fill="#8f979d" />
      <path
        d={`M${x - r * 0.5} ${y}h${r}M${x} ${y - r * 0.5}v${r}`}
        stroke="#5c646a"
        strokeWidth="1"
      />
    </g>
  )
}

// The parts and copper, which never change.
const PARTS = (
  <g>
    <rect
      width={BOARD.w}
      height={BOARD.h}
      rx="5"
      className={styles.boardSheet}
    />
    <path
      className={styles.boardTrace}
      d="M0 34h34l14 14v14M62 78v18l22 22h40l22-14M74 172v20h70l20-20h44M168 104h34l22-22h14M260 54h34l12-12V0M248 156h-34l-20-20v-20M264 164v28h56M120 34h58l14 14h46M34 164H0M160 112v26l-18 18h-48M100 62l20 20v14"
    />
    {[
      [10, 10],
      [310, 10],
      [10, 210],
      [310, 210],
    ].map(([x, y]) => (
      <circle
        key={`${x}-${y}`}
        cx={x}
        cy={y}
        r="4"
        className={styles.boardHole}
      />
    ))}
    <Chip x={78} y={40} w={44} />
    <Chip x={138} y={64} w={52} />
    <Resistor x={36} y={104} bands={['#6b3a1c', '#1a1a1a', '#b3382c']} />
    <Resistor x={196} y={34} bands={['#c9a227', '#6a3d8f', '#6b3a1c']} />
    <Resistor x={128} y={196} bands={['#b3382c', '#c96a20', '#1a1a1a']} />
    <Can x={34} y={138} r={11} />
    <Can x={118} y={148} r={8} />
    <Can x={206} y={194} r={9} />
    {/* The flyback transformer, whose winding makes the high voltage. */}
    <rect x="272" y="118" width="38" height="60" rx="4" fill="#191b20" />
    {[126, 133, 140, 147, 154, 161].map(y => (
      <path key={y} d={`M276 ${y}h30`} stroke="#a35a2a" strokeWidth="3.4" />
    ))}
    {/* The output transistor, bolted to its heatsink. */}
    <path
      d="M272 22h36v44h-36zM278 22v44M284 22v44M290 22v44M296 22v44M302 22v44"
      fill="#3b4148"
      stroke="#59616a"
    />
  </g>
)

// The bare copper tip runs from the point it touches back to the insulation.
const BARE = { x: 9, y: 13 }

const run = ({ x, y }: PadPoint) => {
  const from = { x: x + BARE.x, y: y + BARE.y }
  // A short reach leaves less slack to bow out.
  const slack = Math.min(
    1,
    Math.hypot(from.x - SCREW.x, from.y - SCREW.y) / 110,
  )
  return `M${from.x} ${from.y}C${from.x + 22 * slack} ${from.y + 32 * slack} ${SCREW.x + 46 * slack} ${SCREW.y - 44 * slack} ${SCREW.x} ${SCREW.y}`
}

// A wire with one end under a screw on the chassis. Its other end shorts
// whatever it touches to ground.
export function GroundWire({
  at,
  pressed,
}: {
  at: PadPoint
  pressed: boolean
}) {
  const lift = pressed ? 1.5 : 4
  return (
    <g className={styles.groundWire}>
      <path
        d={run(at)}
        transform={`translate(${lift} ${lift})`}
        stroke="rgb(0 0 0 / 0.4)"
        strokeWidth="6"
      />
      <path d={run(at)} stroke="#8f1f1a" strokeWidth="6" />
      <path d={run(at)} stroke="#d8453a" strokeWidth="3.4" />
      <path
        d={`M${at.x} ${at.y}l${BARE.x} ${BARE.y}`}
        stroke="#8a4f22"
        strokeWidth="4"
      />
      <path
        d={`M${at.x} ${at.y}l${BARE.x} ${BARE.y}`}
        stroke="#f0a465"
        strokeWidth="1.8"
      />
      <circle cx={SCREW.x} cy={SCREW.y} r="8" className={styles.screw} />
      <path
        d={`M${SCREW.x - 5} ${SCREW.y}h10M${SCREW.x} ${SCREW.y - 5}v10`}
        stroke="#4b5157"
        strokeWidth="1.8"
      />
    </g>
  )
}

// The set's circuit board, with a bare point on each circuit the wire can
// short. `on` is the point the wire touches.
export function CircuitBoard({ on }: { on: number | null }) {
  return (
    <>
      {PARTS}
      <rect
        y={BOARD.h}
        width={VIEW.w}
        height={CHASSIS}
        className={styles.chassis}
      />
      <text x={SCREW.x + 16} y={SCREW.y + 4} className={styles.chassisName}>
        ground
      </text>
      {PINS.map(({ slug, x, y }, i) => (
        <g key={slug} className={styles.boardPin} data-on={on === i}>
          <circle cx={x} cy={y} r="15" className={styles.pinHalo} />
          <circle cx={x} cy={y} r="6" className={styles.pinPad} />
        </g>
      ))}
    </>
  )
}

// The names go over the wire, so it never hides one.
export function PinNames() {
  return PINS.map(({ slug, name, x, y }, i) => (
    <text key={slug} x={x} y={y + 25} className={styles.pinName}>
      {i + 1} {name}
    </text>
  ))
}
