import { useImperativeHandle, useRef } from 'react'

import styles from './lab.module.css'
import { greysOf, pathOf, SCOPE } from './soundTrace'

import type { Ref } from 'react'

export interface ScopeScreen {
  // Shows a wave, or a flat line for null.
  show: (wave: Float32Array | null) => void
}

const FLAT = `M0 ${SCOPE.high / 2}H${SCOPE.wide}`

// A wave, with the same samples in grey under it. It is drawn straight to the
// page, because it changes several times a second.
export function Scope({
  caption,
  ref,
}: {
  caption: string
  ref: Ref<ScopeScreen>
}) {
  const path = useRef<SVGPathElement>(null)
  const strip = useRef<HTMLCanvasElement>(null)
  useImperativeHandle(
    ref,
    () => ({
      show: wave => {
        path.current?.setAttribute('d', wave === null ? FLAT : pathOf(wave))
        const canvas = strip.current
        if (canvas === null) return
        // Setting the width clears it as well.
        canvas.width = wave?.length ?? 1
        if (wave !== null)
          canvas
            .getContext('2d')
            ?.putImageData(new ImageData(greysOf(wave), wave.length), 0, 0)
      },
    }),
    [],
  )
  return (
    <figure className={styles.scope}>
      <div className={styles.scopeScreen} aria-hidden="true">
        <svg
          viewBox={`0 0 ${SCOPE.wide} ${SCOPE.high}`}
          preserveAspectRatio="none"
        >
          <path ref={path} d={FLAT} />
        </svg>
        <canvas ref={strip} width={1} height={1} />
      </div>
      <figcaption>{caption}</figcaption>
    </figure>
  )
}
