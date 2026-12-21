import { useEffect, useRef } from 'react'

import { BAR } from '../core/signal/songscore'
import { STEPS } from './drumMachine'
import { labApi } from './labApi'
import {
  FIRST_PATTERN,
  STEPS_BPM,
  stepsOf,
  VOICES,
  voiceIndex,
  withBar,
} from './steps'

import type { Drums } from './drumMachine'
import type { StepsApi } from './labApi'

const stepIndex = (step: number) => {
  if (!Number.isInteger(step) || step < 1 || step > BAR)
    throw new Error(`No step ${step}: steps are 1 to ${BAR}`)
  return step - 1
}

// A script's verbs for the step sequencer, on every experiment, since the
// lab's drum machine plays across them. Steps count from 1, as the grid's
// keys are named.
export function useStepsVerbs(drums: Drums) {
  const live = useRef(drums)
  useEffect(() => {
    live.current = drums
  })
  useEffect(() => {
    const play = () => {
      if (live.current.playing !== STEPS) live.current.toggleTrack(STEPS)
    }
    const verbs: StepsApi = {
      describe: () => ({
        bpm: STEPS_BPM,
        playing: live.current.playing === STEPS,
        pattern: Object.fromEntries(
          VOICES.map((v, i) => [
            v.slug,
            stepsOf(live.current.pattern[i]!).map(n => n + 1),
          ]),
        ),
      }),
      set: (voice, steps) => {
        const v = voiceIndex(voice)
        const at = steps.map(stepIndex)
        live.current.setPattern(now => withBar(now, v, at))
        play()
      },
      toggle: (voice, step) => {
        const v = voiceIndex(voice)
        const n = stepIndex(step)
        live.current.setStep(v, n, !live.current.pattern[v]![n])
        play()
      },
      reset: () => live.current.setPattern(FIRST_PATTERN),
      play,
    }
    labApi.steps = verbs
    return () => {
      if (labApi.steps === verbs) labApi.steps = undefined
    }
  }, [])
}
