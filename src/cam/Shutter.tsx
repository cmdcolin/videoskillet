import { cx } from '../ui/cx'
import styles from './cam.module.css'
import { FlipIcon } from './icons'
import { Thumb } from './Thumb'

import type { Shot } from '../ui/deliver'
import type { Mode } from './Modes'

// The shutter itself: a still in photo mode, and a take started or stopped in
// video mode. `mini` is the small one a sheet carries in its head.
export function ShutterButton(props: {
  mode: Mode
  recording: boolean
  // There is no picture to take. A take in progress can still be stopped.
  disabled: boolean
  mini?: boolean
  onShutter: () => void
}) {
  return (
    <button
      className={cx(
        styles.shutter,
        props.mini === true && styles.shutterMini,
        props.mode === 'video' && styles.shutterVideo,
        props.recording && styles.shutterRec,
      )}
      aria-label={
        props.mode === 'photo'
          ? 'take a photo'
          : props.recording
            ? 'stop recording'
            : 'start recording'
      }
      disabled={props.disabled && !props.recording}
      onClick={() => props.onShutter()}
    />
  )
}

// The last shot at the left, the shutter in the middle and, where a camera can
// be switched, the flip at the right.
export function Shutter(props: {
  shot: Shot | null
  onSaved: () => void
  mode: Mode
  recording: boolean
  disabled: boolean
  finishing: boolean
  flip: { label: string; onClick: () => void } | null
  onShutter: () => void
}) {
  const { flip } = props
  return (
    <div className={styles.row}>
      {props.finishing ? (
        <span className={styles.thumbSaving} role="status">
          saving…
        </span>
      ) : props.shot === null ? (
        <span className={styles.thumbSlot} />
      ) : (
        <Thumb shot={props.shot} onSaved={props.onSaved} />
      )}
      <ShutterButton
        mode={props.mode}
        recording={props.recording}
        disabled={props.disabled}
        onShutter={props.onShutter}
      />
      {flip === null ? (
        <span className={styles.thumbSlot} />
      ) : (
        <button
          className={styles.flip}
          aria-label={flip.label}
          onClick={() => flip.onClick()}
        >
          <FlipIcon />
        </button>
      )}
    </div>
  )
}
