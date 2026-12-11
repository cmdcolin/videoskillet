import styles from './cam.module.css'

const HINTS: [string, string][] = [
  ['swipe', 'left or right to change the preset'],
  ['hold', 'see the original camera picture'],
  ['pinch', 'zoom, or tap a lens stop under the picture'],
  [
    'tap',
    'fire a preset marked tap to fire, or aim the key on presets that key by colour',
  ],
  [
    'drag',
    'a preset to fade it in partway, up or sideways to match the grid; stack as many as you like',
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
