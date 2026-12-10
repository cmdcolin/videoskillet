import { useEffect, useState } from 'react'

import { CC_ROWS } from '../core/gpu/captionrom'

import type { Engine } from '../core/gpu/pipeline'

const LISTINGS: readonly string[] = [
  '7:00  2 CARTOONS',
  '  SAILOR SOLVES ALL WITH SPINACH',
  '7:30  3 YOUR VCR',
  '  WHATEVER YOU TAPED LAST WEEK',
  '8:00  4 COMMERCIALS',
  '  ALL COMMERCIALS. NO SHOW.',
  '8:30  5 CLASSROOM',
  '  DUCK. COVER. TAKE NOTES.',
  '9:00  6 THIS CHANNEL',
  '  YOU ARE HERE. STILL.',
  '9:30  7 SUPERMAN',
  '  RECEPTION PERMITTING',
  '10:00 9 BETTY BOOP',
  '  BOOP BOOP BOOP BOOP BOOP BOOP',
  '10:30 11 PUBLIC ACCESS',
  '  A MAN EXPLAINS DATING',
  '11:00 13 PREMIUM',
  '  DECODER SOLD SEPARATELY',
  '11:30 14 PAY-PER-VIEW',
  '  NOW IN NEGATIVE',
  '12:00 15 MOVIE CHANNEL',
  '  ONE OF FOUR SCRAMBLES. GUESS',
  '12:30 16 SUBSCRIPTION TV',
  '  PLEASE STOP ADJUSTING YOUR SET',
  '1:00  ALL  SIGN-OFF',
  '  SNOW UNTIL 6 AM',
]

const ROLL_MS = 1100

const CRAWL = {
  cgMix: 1,
  cgX: 0.06,
  cgY: 0.62,
  cgScale: 2,
  cgHueDeg: 170,
  cgSat: 0.6,
  cgEdgeX: 4,
  cgEdgeY: 3,
}

const page = (top: number) =>
  Array.from(
    { length: CC_ROWS },
    (_, i) => LISTINGS[(top + i) % LISTINGS.length],
  ).join('\n')

export function useGuide(engine: Engine, active: boolean) {
  const [top, setTop] = useState(0)

  useEffect(() => {
    if (active) engine.applyControls(CRAWL)
  }, [engine, active])

  useEffect(() => {
    if (active) engine.setCaption(page(top))
  }, [engine, active, top])

  useEffect(() => {
    const t = active
      ? setInterval(() => setTop(n => (n + 1) % LISTINGS.length), ROLL_MS)
      : undefined
    return () => clearInterval(t)
  }, [active])
}
