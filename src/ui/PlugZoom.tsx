import own from './ChyronDiagram.module.css'
import { Diagram, Label, Plate, Wire } from './DiagramParts'
import { PlotHandle } from './PlotHandle'
import { Press } from './Press'

const WIDTH = 340
const HEIGHT = 78
const Y_ROW = 28
const C_ROW = 54
const PLUG = { x: 62, w: 56 }
const JACK = { x: 196, w: 142 }
const TOP = 14
const BOTTOM = 68
// Where a pin's tip sits pulled clear of the springs, and seated on them.
const OUT = JACK.x + 6
const IN = JACK.x + 118
const SPRINGS = { from: JACK.x + 86, to: JACK.x + 126 }
const CROSS = { from: 20, to: 50 }

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const tip = (inserted: number) => OUT + (IN - OUT) * inserted

// An S-video lead seated in a jack, drawn from the side so a pin can be drawn
// part of the way out. `pin` is the engine's own reading: above 0 the luma pin
// is the one backing out, below 0 the chroma pin. Dragging a pin's tip sets
// how far it sits in its springs, and the node on the lead wires it as the
// mirror image of its plug, luma onto the chroma pin. One pin backs out at a
// time, so pushing a seated pin further in leaves the other pin where it is.
// The chroma pin's contact is its drawn insertion raised to `chromaCurve`.
export function PlugZoom({
  pin,
  mirror,
  chromaCurve = 1,
  onPin,
  onGrab,
}: {
  pin: number
  mirror?: { on: boolean; toggle: () => void }
  chromaCurve?: number
  onPin: (pin: number) => void
  onGrab: () => void
}) {
  const mirrored = mirror?.on ?? false
  const seated = {
    luma: 1 - Math.max(0, pin),
    chroma: (1 - Math.max(0, -pin)) ** (1 / chromaCurve),
  }
  const lead = (row: number, other: number) =>
    mirrored
      ? `M8 ${row} H${CROSS.from} L${CROSS.to} ${other} H${PLUG.x}`
      : `M8 ${row} H${PLUG.x}`
  const row = (name: 'luma' | 'chroma', y: number) => {
    const inserted = seated[name]
    const x = tip(inserted)
    const pulled = inserted < 1
    const otherOut = seated[name === 'luma' ? 'chroma' : 'luma'] < 1
    const set = (at: number) => {
      if (at < 1 || !otherOut)
        onPin(name === 'luma' ? 1 - clamp(at) : clamp(at) ** chromaCurve - 1)
    }
    return (
      <>
        <Wire
          d={`M${PLUG.x + PLUG.w} ${y} H${x}`}
          look={pulled ? 'on' : 'plain'}
        />
        <path
          d={`M${SPRINGS.from} ${y - 4} H${SPRINGS.to} M${SPRINGS.from} ${y + 4} H${SPRINGS.to}`}
          className={own.slash}
        />
        <Label
          x={(PLUG.x + PLUG.w + JACK.x) / 2}
          y={y - 4}
          anchor="middle"
          on={pulled}
        >
          {pulled ? `${Math.round(inserted * 100)}% in` : 'seated'}
        </Label>
        <PlotHandle
          axis="x"
          x={x}
          y={y}
          label={`${name} pin`}
          reading={`${Math.round(inserted * 100)}% seated`}
          readout={false}
          value={inserted}
          range={{ min: 0, max: 1 }}
          onGrab={onGrab}
          onMove={at => set((at.x - OUT) / (IN - OUT))}
          onNudge={dx => set(inserted + dx * 0.05)}
        />
      </>
    )
  }
  return (
    <Diagram width={WIDTH} height={HEIGHT} label="S-video plug in its jack">
      {() => (
        <>
          <Label x={PLUG.x + PLUG.w / 2} y={TOP - 5} anchor="middle">
            plug
          </Label>
          <Label x={JACK.x + JACK.w / 2} y={TOP - 5} anchor="middle">
            jack
          </Label>
          <Plate x={PLUG.x} y={TOP} w={PLUG.w} h={BOTTOM - TOP} inert />
          <Plate x={JACK.x} y={TOP} w={JACK.w} h={BOTTOM - TOP} inert />
          <Label x={0} y={Y_ROW - 4}>
            Y
          </Label>
          <Label x={0} y={C_ROW - 4}>
            C
          </Label>
          <Wire d={lead(Y_ROW, C_ROW)} look={mirrored ? 'on' : 'plain'} />
          <Wire d={lead(C_ROW, Y_ROW)} look={mirrored ? 'on' : 'plain'} />
          {mirror === undefined ? null : (
            <>
              <Press
                label="wire the lead as the mirror of its plug"
                pressed={mirrored}
                onPress={mirror.toggle}
              >
                <rect
                  x={CROSS.from - 2}
                  y={Y_ROW - 4}
                  width={CROSS.to - CROSS.from + 4}
                  height={C_ROW - Y_ROW + 8}
                  className={own.hit}
                />
                <circle
                  cx={(CROSS.from + CROSS.to) / 2}
                  cy={(Y_ROW + C_ROW) / 2}
                  r={3.5}
                  className={mirrored ? own.junction : own.node}
                />
              </Press>
              <Label
                x={(CROSS.from + CROSS.to) / 2}
                y={HEIGHT - 2}
                anchor="middle"
                on={mirrored}
              >
                {mirrored ? 'mirrored' : 'straight'}
              </Label>
            </>
          )}
          {row('luma', Y_ROW)}
          {row('chroma', C_ROW)}
        </>
      )}
    </Diagram>
  )
}
