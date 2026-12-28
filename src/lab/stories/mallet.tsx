import { useRef } from 'react'
import { createPortal } from 'react-dom'

import styles from '../lab.module.css'
import mallet from '../photos/mallet.webp?url'
import { primeSmack, smack } from '../smack'

// Turned from where the button rests, which stays put under the pointer so a
// quick second press meets it too.
const RAISED = 'rotate(0deg)'
const STRUCK = 'rotate(-20deg)'
const DOWN_MS = 150
const BACK_MS = 420

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function useMallet(
  perch: HTMLElement | null,
  onStrike: (byKick: boolean) => void,
) {
  const picture = useRef<HTMLImageElement>(null)
  const moving = useRef<Animation | null>(null)

  const shake = () => {
    perch?.parentElement?.animate(
      [
        { transform: 'translate(0, 0)' },
        { transform: 'translate(-3px, 3px) rotate(-0.4deg)' },
        { transform: 'translate(2px, -1px)' },
        { transform: 'translate(0, 0)' },
      ],
      { duration: still() ? 0 : 240, easing: 'ease-out' },
    )
  }

  const rest = () => {
    moving.current?.cancel()
    moving.current = null
  }

  const recoil = () => {
    if (still()) return
    moving.current =
      picture.current?.animate(
        [
          { transform: STRUCK },
          { transform: 'rotate(-15deg)', offset: 0.25 },
          { transform: RAISED },
        ],
        { duration: BACK_MS, easing: 'ease-out' },
      ) ?? null
  }

  // A hand plays this in time with music, so the hit lands on the press and only
  // the recoil is drawn.
  const swing = () => {
    rest()
    smack()
    shake()
    onStrike(false)
    recoil()
  }

  // Lands on a kick that is sounding now, with no smack over the music. Where the
  // next kick is known, `nextMs` from now, the mallet comes down again to meet it.
  const land = (nextMs: number | null) => {
    rest()
    shake()
    onStrike(true)
    const el = picture.current
    if (el === null || still()) return
    if (nextMs === null) {
      recoil()
      return
    }
    const down = Math.min(DOWN_MS, nextMs / 2)
    const back = Math.min(BACK_MS, nextMs - down)
    const round = el.animate(
      [
        { transform: STRUCK, easing: 'ease-out' },
        { transform: RAISED, offset: back / nextMs },
        {
          transform: RAISED,
          offset: 1 - down / nextMs,
          easing: 'cubic-bezier(0.5, 0, 1, 0.6)',
        },
        { transform: STRUCK },
      ],
      // Held down for the frame or two a kick may come late.
      { duration: nextMs, endDelay: 60, fill: 'forwards' },
    )
    moving.current = round
    round.onfinish = rest
  }

  const element =
    perch === null
      ? null
      : createPortal(
          <div className={styles.mallet}>
            <button
              type="button"
              aria-label="Hit the TV"
              title="Hit the TV (W)"
              onPointerEnter={primeSmack}
              onPointerDown={e => {
                if (e.button === 0) swing()
              }}
              // A press from the keyboard or a screen reader has no pointer.
              onClick={e => {
                if (e.detail === 0) swing()
              }}
            >
              <img ref={picture} src={mallet} alt="" draggable={false} />
            </button>
          </div>,
          perch,
        )

  return { swing, land, rest, element }
}
