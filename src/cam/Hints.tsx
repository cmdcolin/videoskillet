import styles from './cam.module.css'

const HINTS: [string, string][] = [
  ['swipe', 'step to the next or previous look'],
  ['hold', 'see the camera without the look'],
  ['pinch', 'zoom, or tap a lens stop under the picture'],
  [
    'tap',
    'fire a look marked tap to fire, or aim the key on looks that key by colour',
  ],
  [
    'drag up',
    'on a picture below, mixes it in partway; stack as many as you like',
  ],
]

export function Hints(props: { onClose: () => void }) {
  return (
    <div className={styles.hints} onClick={() => props.onClose()}>
      <dl>
        {HINTS.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <button className={styles.hintsClose} onClick={() => props.onClose()}>
        tap to close
      </button>
    </div>
  )
}
