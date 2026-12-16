import { useRef } from 'react'
import { createPortal } from 'react-dom'

import { Help } from '../Help'
import styles from '../lab.module.css'
import mallet from '../photos/mallet.webp?url'
import { primeSmack, smack } from '../smack'

const RAISED = 'rotate(-6deg)'
const STRUCK = 'rotate(-26deg)'
const DOWN_MS = 150
const BACK_MS = 420

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function useMallet(perch: HTMLElement | null, onStrike: () => void) {
  const button = useRef<HTMLButtonElement>(null)

  const knock = () => {
    perch?.parentElement?.animate(
      [
        { transform: 'translate(0, 0)' },
        { transform: 'translate(-3px, 3px) rotate(-0.4deg)' },
        { transform: 'translate(2px, -1px)' },
        { transform: 'translate(0, 0)' },
      ],
      { duration: still() ? 0 : 240, easing: 'ease-out' },
    )
    smack()
    onStrike()
  }

  const swing = () => {
    primeSmack()
    const el = button.current
    if (el === null) {
      knock()
    } else if (el.getAnimations().length === 0) {
      el.animate([{ transform: RAISED }, { transform: STRUCK }], {
        duration: still() ? 0 : DOWN_MS,
        easing: 'cubic-bezier(0.5, 0, 1, 0.6)',
      }).onfinish = () => {
        knock()
        el.animate(
          [
            { transform: STRUCK },
            { transform: 'rotate(-21deg)', offset: 0.25 },
            { transform: RAISED },
          ],
          { duration: still() ? 0 : BACK_MS, easing: 'ease-out' },
        )
      }
    }
  }

  const element =
    perch === null
      ? null
      : createPortal(
          <div className={styles.mallet}>
            <button
              ref={button}
              type="button"
              aria-label="Whack the set"
              title="Whack the set (W)"
              onClick={swing}
            >
              <img src={mallet} alt="" draggable={false} />
            </button>
            <Help label="What is the mallet?">
              A rubber mallet for knocking the set. The jolt can knock parts
              loose, which can fix the picture or make it worse.
            </Help>
          </div>,
          perch,
        )

  return { swing, element }
}
