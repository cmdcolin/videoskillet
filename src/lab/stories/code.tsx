import { useEffect, useRef, useState } from 'react'

import { Button } from '../../ui/LabDiagram'
import { withDrums } from '../drumMachine'
import styles from '../lab.module.css'
import { labApi } from '../labApi'
import { Extra } from '../more'
import { FIRST_CODE, messageOf, runSound } from '../soundCode'

import type { Drums } from '../drumMachine'
import type { CodeApi } from '../labApi'
import type { StoryProps } from '../story'

// What was typed, kept while the reader visits another experiment.
let kept = FIRST_CODE

export const CodePanel = withDrums(function CodeBooth({
  engine,
  on,
  drums,
}: StoryProps & { drums: Drums }) {
  const [code, setCode] = useState(kept)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState('')
  const stopSound = useRef<(() => void) | null>(null)

  const stop = () => {
    stopSound.current?.()
    stopSound.current = null
    setPlaying(false)
  }
  const write = (text: string) => {
    kept = text
    setCode(text)
  }
  const run = (text: string) => {
    stop()
    drums.stop()
    try {
      stopSound.current = runSound(engine, text, message => {
        stop()
        setError(message)
      })
      setPlaying(true)
      setError('')
      return ''
    } catch (e) {
      setError(messageOf(e))
      return messageOf(e)
    }
  }

  // One sound at a time: a loop from the header takes over, and so does the
  // set's power switch.
  const other = drums.playing !== null
  useEffect(() => {
    if (other || !on) stop()
  }, [other, on])
  useEffect(() => () => stopSound.current?.(), [])

  const live = useRef({ run, write, stop })
  useEffect(() => {
    live.current = { run, write, stop }
  })
  useEffect(() => {
    const verbs: CodeApi = {
      read: () => kept,
      run: (text = kept) => {
        live.current.write(text)
        return live.current.run(text)
      },
      stop: () => live.current.stop(),
    }
    labApi.code = verbs
    return () => {
      if (labApi.code === verbs) labApi.code = undefined
    }
  }, [])

  return (
    <div className={styles.booth}>
      <div className={styles.row}>
        <button
          type="button"
          className={styles.playKey}
          title="Run the code (Ctrl+Enter)"
          onClick={() => run(code)}
        >
          {playing ? 'Run again' : 'Run'}
        </button>
        {playing ? (
          <Button type="button" onClick={stop}>
            Stop
          </Button>
        ) : null}
        {code === FIRST_CODE ? null : (
          <Button type="button" onClick={() => write(FIRST_CODE)}>
            Reset the code
          </Button>
        )}
      </div>
      {error === '' ? null : (
        <p className={styles.codeError} role="alert">
          {error}
        </p>
      )}
      <textarea
        className={styles.codeEditor}
        aria-label="Code"
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        wrap="off"
        value={code}
        onChange={e => write(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            run(code)
          }
        }}
      />
      <Extra>
        <p className={styles.stickHint}>
          For other pictures, open another experiment, press Code and choose
          Live state. The settings listed there work in tv.set and tv.move.
        </p>
      </Extra>
    </div>
  )
})
