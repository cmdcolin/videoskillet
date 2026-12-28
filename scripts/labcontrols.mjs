// Do the lab's controls share one type size and one height?
//
//   npx astro dev --port 5401
//   node scripts/labcontrols.mjs [origin]
//
// Needs a dev server already running (see docs/DEVELOPMENT.md).
//
// A lab story puts the header's menus, its segments, its throws and Code side
// by side, so a control that sets its own size stands out at once. This opens
// every story, reads each bordered button and select outside the drawings, and
// fails when one is not --fs type in a --ctl-h box. The set picker under the
// picture is a quiet choice in the small size and is left out, as are the
// drawn hardware, bender's pedals, the help mark and controls styled as links.

import { launchFirefox } from './browser.mjs'

const origin = process.argv[2] ?? 'http://localhost:5401'
const STORIES = [
  'feedback',
  'joystick',
  'camera',
  'pinmatrix',
  'vhs',
  'torn',
  'pulledtape',
  'dirtymixer',
  'chromakey',
  'audioglitch',
  'bender',
  'pedals',
  'tapeloop',
  'noinput',
  'pinchfont',
  'enhancer',
  'loosecable',
  'pirate',
  'dish',
  'scrambler',
  'slantroll',
  'magnet',
  'shortcircuit',
]
const TOLERANCE = 0.5

const browser = await launchFirefox()
const bad = []
let total = 0
for (const [i, story] of STORIES.entries()) {
  const page = await browser.newPage()
  await page.setViewport({ width: 1400, height: 900 })
  // A query per story, because a change of hash alone does not load a page.
  await page.goto(`${origin}/lab/?n=${i}#story=${story}`, {
    waitUntil: 'domcontentloaded',
  })
  await new Promise(r => setTimeout(r, 7000))
  const found = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement)
    const px = v => parseFloat(v) * (v.endsWith('rem') ? 16 : 1)
    const fs = px(root.getPropertyValue('--fs').trim())
    const ctlH = px(root.getPropertyValue('--ctl-h').trim())
    const skip = el =>
      el.closest(
        '[class*=drawing], [class*=setLine], [class*=sidebar], [class*=mallet], [class*=_tv_], [class*=helpButton], [class*=stompbox]',
      ) !== null
    return {
      fs,
      ctlH,
      controls: [...document.querySelectorAll('main button, main select')]
        .filter(el => {
          const s = getComputedStyle(el)
          const r = el.getBoundingClientRect()
          return (
            r.width > 0 &&
            s.visibility !== 'hidden' &&
            parseFloat(s.borderTopWidth) > 0 &&
            s.borderTopColor !== 'rgba(0, 0, 0, 0)' &&
            !skip(el)
          )
        })
        .map(el => ({
          label: (el.textContent || el.getAttribute('aria-label') || '')
            .trim()
            .replace(/\s+/g, ' ')
            .slice(0, 28),
          fontSize: parseFloat(getComputedStyle(el).fontSize),
          height: Math.round(el.getBoundingClientRect().height * 10) / 10,
        })),
    }
  })
  total += found.controls.length
  for (const c of found.controls)
    if (
      Math.abs(c.fontSize - found.fs) > 0.01 ||
      Math.abs(c.height - found.ctlH) > TOLERANCE
    )
      bad.push({ story, ...c, want: `${found.fs}px in ${found.ctlH}px` })
  await page.close()
}
await browser.close()
console.log(`${total} controls across ${STORIES.length} stories`)
if (bad.length) console.table(bad)
process.exit(bad.length ? 1 : 0)
