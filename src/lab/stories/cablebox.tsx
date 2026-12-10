import { Device, Stepper } from './device'

export function CableBox({
  powered,
  toggle,
  trim,
  live,
  onTune,
}: {
  powered: boolean
  toggle: () => void
  trim: (step: number) => void
  live: boolean
  onTune: () => void
}) {
  return (
    <Device title="Decoder box" channel={13} live={live} onTune={onTune}>
      <Stepper down="Gate earlier" up="Gate later" onStep={trim}>
        <button type="button" aria-pressed={powered} onClick={toggle}>
          {powered ? 'On' : 'Off'}
        </button>
        <span>Gate timing</span>
      </Stepper>
    </Device>
  )
}
