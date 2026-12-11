import own from './ChyronDiagram.module.css'
import { isBad, toggledMode } from './contactMode'
import { Diagram, Label, Plate, Wire } from './DiagramParts'
import { PlotHandle } from './PlotHandle'
import { Press } from './Press'

import type { Contact } from './contactMode'

const WIDTH = 340
const HEIGHT = 78
const TOP = 14
const BOTTOM = 68
const ROWS = { pin: 28, shield: 54 } as const
const JACK = { x: 196, w: 142 }
const PLUG_W = 56
const SEATED = JACK.x - 2
const TRAVEL = 48
const TIP = 118
const SPRINGS = { from: JACK.x + 86, to: JACK.x + 126 }
const NAMES = { pin: 'centre pin', shield: 'shield' } as const

const clamp = (v: number) => Math.min(1, Math.max(0, v))

export function ContactZoom({
  loose,
  mode,
  onLoose,
  onMode,
  onGrab,
}: {
  loose: number
  mode: number
  onLoose: (loose: number) => void
  onMode: (mode: number) => void
  onGrab: () => void
}) {
  const right = SEATED - TRAVEL * loose
  const left = right - PLUG_W
  const set = (at: number) => onLoose(clamp(at))
  const row = (contact: Contact) => {
    const y = ROWS[contact]
    const bad = isBad(mode, contact)
    return (
      <Press
        key={contact}
        label={`${NAMES[contact]} ${bad ? 'bad contact' : 'good contact'}`}
        pressed={bad}
        onPress={() => {
          const next = toggledMode(mode, contact)
          if (next !== mode) {
            onGrab()
            onMode(next)
          }
        }}
      >
        <rect
          x={JACK.x + 2}
          y={y - 10}
          width={JACK.w - 4}
          height={20}
          rx={3}
          className={bad ? own.hitOpen : own.hit}
        />
        <Wire
          d={`M${right} ${y} H${right + TIP}`}
          look={bad ? 'on' : 'plain'}
        />
        <path
          d={`M${SPRINGS.from} ${y - 4} H${SPRINGS.to} M${SPRINGS.from} ${y + 4} H${SPRINGS.to}`}
          className={own.slash}
        />
        <Label x={JACK.x + 8} y={y - 3} on={bad}>
          {NAMES[contact]}
        </Label>
      </Press>
    )
  }
  return (
    <Diagram width={WIDTH} height={HEIGHT} label="RCA plug in its jack">
      {() => (
        <>
          <Label x={left + PLUG_W / 2} y={TOP - 5} anchor="middle">
            plug
          </Label>
          <Label x={JACK.x + JACK.w / 2} y={TOP - 5} anchor="middle">
            jack
          </Label>
          <Wire d={`M8 ${ROWS.pin} H${left}`} />
          <Wire d={`M8 ${ROWS.shield} H${left}`} />
          <Label x={0} y={ROWS.pin - 4}>
            signal
          </Label>
          <Label x={0} y={ROWS.shield - 4}>
            ground
          </Label>
          <Plate x={left} y={TOP} w={PLUG_W} h={BOTTOM - TOP} inert />
          <Plate x={JACK.x} y={TOP} w={JACK.w} h={BOTTOM - TOP} inert />
          {row('pin')}
          {row('shield')}
          <Label
            x={left + PLUG_W / 2}
            y={HEIGHT - 2}
            anchor="middle"
            on={loose > 0}
          >
            {loose > 0 ? `${Math.round(loose * 100)}% loose` : 'seated'}
          </Label>
          <PlotHandle
            axis="x"
            x={left + PLUG_W / 2}
            y={(TOP + BOTTOM) / 2}
            label="plug looseness"
            reading={`${Math.round(loose * 100)}% loose`}
            readout={false}
            value={loose}
            range={{ min: 0, max: 1 }}
            onGrab={onGrab}
            onMove={at => set((SEATED - PLUG_W / 2 - at.x) / TRAVEL)}
            onNudge={dx => set(loose - dx * 0.05)}
          />
        </>
      )}
    </Diagram>
  )
}
