import { useEffect, useRef, useState } from 'react'

import { ToggleButtonGroup } from '../ui/LabDiagram'
import { CAN_SHARE_SOUND, MIC, OWN, TRACKS } from './drumMachine'
import styles from './lab.module.css'

import type { useDrumMachine } from './drumMachine'

// Lights the Bass hit key with the audio's onset envelope, so every kick shows
// on the page even with the sound muted.
function useKickLamp(drums: ReturnType<typeof useDrumMachine>) {
  const key = useRef<HTMLButtonElement>(null)
  const { wired, kick } = drums
  useEffect(() => {
    if (!wired) return undefined
    let frame = 0
    let shown = -1
    const tick = () => {
      const level = Math.round(kick() * 100) / 100
      if (level !== shown) {
        key.current?.style.setProperty('--kick', `${level}`)
        shown = level
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // oxlint-disable-next-line react/exhaustive-deps
  }, [wired])
  return key
}

const SOUNDS = ['Off', ...TRACKS.map(t => t.name), 'Audio file', 'Mic']
const OFF = 0
const FILE_KEY = OWN + 1

export function DrumKeys({
  drums,
}: {
  drums: ReturnType<typeof useDrumMachine>
}) {
  const lamp = useKickLamp(drums)
  const picker = useRef<HTMLInputElement>(null)
  const { playing } = drums
  const [computer, setComputer] = useState(false)
  const showComputer = computer || playing === MIC
  const pick = () => picker.current?.click()
  return (
    <div
      className={`${styles.drumKeys} ${drums.started ? '' : styles.calling}`}
      data-calls={drums.chosen + 2}
    >
      <span className={styles.lineLabel} aria-hidden="true">
        Sound
      </span>
      <ToggleButtonGroup
        label="Sound"
        options={SOUNDS}
        value={playing === null ? OFF : playing + 1}
        focusOnly={drums.ownName === '' ? [FILE_KEY] : []}
        onChange={i => {
          if (i === OFF) {
            if (playing !== null) drums.toggleTrack(playing)
          } else if (i === FILE_KEY && drums.ownName === '') pick()
          else if (playing !== i - 1) drums.toggleTrack(i - 1)
        }}
      />
      <button
        ref={lamp}
        type="button"
        className={styles.kickLamp}
        onClick={drums.thump}
      >
        Bass hit
      </button>
      {drums.ownName === '' ? null : (
        <button
          type="button"
          className={styles.trackName}
          title="Pick another file"
          onClick={pick}
        >
          {drums.ownName}
        </button>
      )}
      <button
        type="button"
        className={styles.computerToggle}
        aria-expanded={showComputer}
        onClick={() => setComputer(open => !open)}
      >
        Use your computer&rsquo;s sound
      </button>
      {showComputer ? <ComputerSound drums={drums} /> : null}
      <input
        ref={picker}
        type="file"
        accept="audio/*,video/*"
        hidden
        onChange={e => {
          const file = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (file !== undefined) drums.openOwn(file)
        }}
      />
    </div>
  )
}

type System = 'windows' | 'mac' | 'linux'

const SYSTEMS: readonly { id: System; name: string }[] = [
  { id: 'windows', name: 'Windows' },
  { id: 'mac', name: 'Mac' },
  { id: 'linux', name: 'Linux' },
]

const thisSystem = (): System => {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent
  return ua.includes('Windows')
    ? 'windows'
    : ua.includes('Mac OS') || ua.includes('Macintosh')
      ? 'mac'
      : 'linux'
}

const LINUX_COMMAND =
  'pactl load-module module-remap-source master=@DEFAULT_MONITOR@ source_name=system_audio'

// The steps that turn a machine's output into an input this page can hear.
// They name the menus the reader will see, in the order they will see them.
function LoopbackSteps({ system }: { system: System }) {
  const [copied, setCopied] = useState(false)
  if (system === 'windows')
    return (
      <ol>
        <li>
          Open Sound settings, then More sound settings, then the Recording tab.
        </li>
        <li>
          Right-click the list, tick Show Disabled Devices, then right-click
          Stereo Mix and choose Enable. If there is no Stereo Mix, install the
          free VB-CABLE and set CABLE Input as your speakers.
        </li>
        <li>
          Press Mic above and choose Stereo Mix (or CABLE Output) as the input.
        </li>
      </ol>
    )
  if (system === 'mac')
    return (
      <ol>
        <li>Install the free BlackHole 2ch driver.</li>
        <li>
          In Audio MIDI Setup, press +, create a Multi-Output Device, and tick
          your speakers and BlackHole 2ch. Choose it as the sound output.
        </li>
        <li>Press Mic above and choose BlackHole 2ch as the input.</li>
      </ol>
    )
  return (
    <ol>
      <li>
        Run this in a terminal: <code>{LINUX_COMMAND}</code>{' '}
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(LINUX_COMMAND).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            })
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </li>
      <li>Press Mic above and choose system_audio as the input.</li>
    </ol>
  )
}

// How the sound a computer is playing reaches the page. A page hears only
// inputs, so the machine's output arrives as a shared tab's sound in Chrome and
// Edge, or anywhere as a loopback input picked under Mic.
function ComputerSound({
  drums,
}: {
  drums: ReturnType<typeof useDrumMachine>
}) {
  const [system, setSystem] = useState(thisSystem)
  const listening = drums.playing === MIC
  return (
    <div className={styles.soundIn}>
      {listening && drums.sharing ? <p>Listening to a shared tab.</p> : null}
      {listening && !drums.sharing && drums.inputs.length > 1 ? (
        <label>
          Input{' '}
          <select
            value={drums.micId}
            onChange={e => drums.pickInput(e.currentTarget.value)}
          >
            {drums.inputs.map(input => (
              <option key={input.id} value={input.id}>
                {input.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {CAN_SHARE_SOUND ? (
        <p>
          <button type="button" onClick={drums.shareTab}>
            Share a tab&rsquo;s sound
          </button>{' '}
          then pick the tab playing the music and tick Also share tab audio. Or
          use a loopback input:
        </p>
      ) : (
        <p>
          To use the sound your computer is playing, turn its output into an
          input:
        </p>
      )}
      <ToggleButtonGroup
        label="Your computer"
        options={SYSTEMS.map(sys => sys.name)}
        value={SYSTEMS.findIndex(sys => sys.id === system)}
        onChange={i => setSystem(SYSTEMS[i]!.id)}
        small
      />
      <LoopbackSteps system={system} />
    </div>
  )
}
