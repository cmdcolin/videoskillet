import { RasterPanel } from './BandLane'
import styles from './CableDiagram.module.css'
import { cableLine, contactBands, humColumn } from './cableModel'
import { ContactZoom } from './ContactZoom'
import { sliderFor, snapToStep } from './controls'
import { useControlsApi } from './ControlsContext'
import {
  boxWidth,
  ire,
  openBox,
  polyline,
  stageBoxes,
  useReadings,
  useSelectedBox,
} from './diagram'
import { Boxes, BoxRows, Chain, Diagram } from './DiagramParts'
import { alongRange } from './plotAlong'
import { PlugZoom } from './PlugZoom'
import { FEED_CABLE_KEYS, FEED_CABLE_OPENS } from './schematicKeys'
import { LINE_US, PICTURE_BAND } from './testLine'
import { TracePlot } from './TracePlot'

type Feed = 'a' | 'b'
type Part = keyof (typeof FEED_CABLE_OPENS)['a']

const WIDTH = 340
const ROW_Y = 14
const H = 20
const ORDER = [
  'snow',
  'hum',
  'plug',
  'flip',
  'load',
] as const satisfies readonly Part[]
const COL = {
  snow: { x: 30, w: boxWidth('snow') },
  hum: { x: 81, w: boxWidth('hum') },
  plug: { x: 126, w: boxWidth('plug') },
  flip: { x: 177, w: boxWidth('flip') },
  load: { x: 228, w: boxWidth('load') },
} satisfies Record<Part, { x: number; w: number }>

const PLOT = { top: 50, bottom: 98 }
const LINE = { left: 24, right: 164, ...PLOT }
const WIDE_LINE = { left: 24, right: 336, ...PLOT }
const RASTER = { left: 200, right: 336, ...PLOT }
const HEIGHT = PLOT.bottom + 14
const LANES = {
  pin: [0, 0.28],
  shield: [0.33, 0.61],
  hum: [0.68, 1],
} as const
const HUM_RANGE_IRE = 40
const IRE_SCALE = { lo: -110, hi: 210, ticks: [0, 100], reference: 0 }

const laneX = (lane: keyof typeof LANES, at: 0 | 1) =>
  RASTER.left + (RASTER.right - RASTER.left) * LANES[lane][at]

// The adapter's own capacitor, the corner a mirrored lead puts the luma
// through.
const ADAPTER_MHZ = 3

function FeedCableDiagram({
  feed,
  zoom,
}: {
  feed: Feed
  zoom: 'panel' | 'svideo' | 'contact'
}) {
  const OPENS = FEED_CABLE_OPENS[feed]
  const r = useReadings(FEED_CABLE_KEYS[feed])
  const rows = zoom === 'panel'
  const pick = useSelectedBox(rows ? null : 'plug')
  const { writeControl, beginHand } = useControlsApi()
  const hum = r.value(OPENS.hum[0])
  const amount = r.value(OPENS.plug[0])
  const mode = r.value(OPENS.plug[1])
  const pin = r.value(OPENS.plug[2])
  const cap = r.value(OPENS.plug[3])
  const flip = r.value(OPENS.flip[0])
  const load = r.value(OPENS.load[0])
  const live = ORDER.map(id => r.touched(...OPENS[id]))
  const contacts = contactBands(amount, mode)
  const humPoints = humColumn(hum)
  const humCentre = (laneX('hum', 0) + laneX('hum', 1)) / 2
  const humSwing = (laneX('hum', 1) - laneX('hum', 0)) / 2
  const humPath = polyline(
    humPoints.map((value, i) => [
      humCentre + (value / HUM_RANGE_IRE) * humSwing,
      RASTER.top + ((RASTER.bottom - RASTER.top) * i) / (humPoints.length - 1),
    ]),
  )

  const box = stageBoxes(OPENS, H, r)
  const who = feed.toUpperCase()
  const contact = `The plug at the mixer's ${who} jack making and breaking contact in bands of lines, re-rolled every frame. The centre pin opens the path; the shield loses its ground reference.`
  const svideo = `An S-video lead with one pin out of the jack passes only the other wire: the chroma pin carries ${who}'s colour and burst, and the luma pin its picture and sync. A lead wired as the mirror image of its plug puts the luma through the adapter's capacitor, which passes its edges.`
  const boxes = [
    box(
      'snow',
      COL.snow,
      ROW_Y,
      'snow',
      `Snow on ${who}'s feed alone, from a long antenna run or a bad patch cable ahead of the mixer. It is flat across the video band.`,
    ),
    box(
      'hum',
      COL.hum,
      ROW_Y,
      'hum',
      `A ground loop on ${who}'s cable alone, this deck's outlet against the mixer's. It lifts ${who}'s sync tips with the picture, and the sign picks which leg of the mains it rides.`,
    ),
    box(
      'plug',
      COL.plug,
      ROW_Y,
      'plug',
      zoom === 'panel'
        ? `${contact} ${svideo}`
        : zoom === 'svideo'
          ? svideo
          : contact,
    ),
    box(
      'flip',
      COL.flip,
      ROW_Y,
      'flip',
      `Signal and ground swapped on ${who}'s connector, negating its waveform and its sync before the mixer.`,
    ),
    box(
      'load',
      COL.load,
      ROW_Y,
      'load',
      `Termination on ${who}'s cable alone: negative is double-terminated and arrives dim, positive is open and runs hot with ringing.`,
    ),
  ]

  // The zooms loosen the plug, pull the S-video pins and wire the mirrored
  // lead, so the rows under them keep the bad-contact choice, which also
  // names the S-video pins.
  const open = openBox(boxes, pick.selected)
  const zoomed: readonly string[] = [
    OPENS.plug[0],
    OPENS.plug[2],
    OPENS.plug[3],
  ]
  const shown = {
    ...open,
    keys: rows ? open.keys?.filter(k => !zoomed.includes(k)) : open.keys && [],
  }

  return (
    <>
      <Diagram width={WIDTH} height={HEIGHT} label={`feed ${who} cable`}>
        {arrow => (
          <>
            <Chain
              arrow={arrow}
              y={ROW_Y}
              from={0}
              to={WIDTH - 2}
              stages={ORDER.map((id, i) => ({ at: COL[id], live: live[i]! }))}
              input="deck"
              output="to the mixer"
            />

            <Boxes boxes={boxes} pick={pick} />

            <TracePlot
              {...(rows ? LINE : WIDE_LINE)}
              title="one line, IRE"
              values={cableLine({
                polarityFlip: flip,
                termination: load,
                chromaPinOnly: pin,
                seriesCapMHz: cap,
                scramble: 0,
                scrambleMode: 0,
              })}
              scale={IRE_SCALE}
              format={ire}
              ends={['0', `${LINE_US.toFixed(1)} µs`]}
              along={alongRange(0, LINE_US, 'µs')}
              band={PICTURE_BAND}
              look={
                flip !== 0 || load !== 0 || pin !== 0 || cap !== 0
                  ? 'on'
                  : 'plain'
              }
            />

            {rows && (
              <RasterPanel
                {...RASTER}
                title="one frame, example"
                lanes={[
                  {
                    name: 'pin',
                    span: LANES.pin,
                    on: amount > 0,
                    layers: [{ bands: contacts.pin, className: styles.pin! }],
                  },
                  {
                    name: 'shield',
                    span: LANES.shield,
                    on: amount > 0,
                    layers: [
                      { bands: contacts.shield, className: styles.shield! },
                    ],
                  },
                  { name: 'hum', span: LANES.hum, on: hum !== 0, layers: [] },
                ]}
              >
                {hum !== 0 && <path d={humPath} className={styles.trace} />}
              </RasterPanel>
            )}
          </>
        )}
      </Diagram>
      {zoom !== 'svideo' && (!rows || pick.selected === 'plug') ? (
        <ContactZoom
          loose={amount}
          mode={mode}
          onGrab={beginHand}
          onLoose={at =>
            writeControl(
              OPENS.plug[0],
              snapToStep(sliderFor(OPENS.plug[0]), at),
            )
          }
          onMode={at => writeControl(OPENS.plug[1], at)}
        />
      ) : null}
      {zoom !== 'contact' && (!rows || pick.selected === 'plug') ? (
        <PlugZoom
          pin={pin}
          mirror={{
            on: cap > 0,
            toggle: () => {
              beginHand()
              writeControl(OPENS.plug[3], cap > 0 ? 0 : ADAPTER_MHZ)
            },
          }}
          onGrab={beginHand}
          onPin={v =>
            writeControl(OPENS.plug[2], snapToStep(sliderFor(OPENS.plug[2]), v))
          }
        />
      ) : null}
      <BoxRows {...shown} />
    </>
  )
}

export const FeedACableDiagram = () => (
  <FeedCableDiagram feed="a" zoom="panel" />
)
export const FeedBCableDiagram = () => (
  <FeedCableDiagram feed="b" zoom="panel" />
)

// Feed A's drawing with no rows under it, for a page outside the panel to work
// one zoom by hand. The zoom stays drawn whichever box is open, and the contact
// plot, which the zooms do not drive, gives its room to the line.
export const FeedPlugBends = () => <FeedCableDiagram feed="a" zoom="svideo" />
export const FeedContactBends = () => (
  <FeedCableDiagram feed="a" zoom="contact" />
)
