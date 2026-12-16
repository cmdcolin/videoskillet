// Does every gallery card start its clip when it is hovered?
//
//   node scripts/hovercheck.mjs [url] [dwellMs]
//
// Opens the landing page in a fresh Firefox Nightly profile, so every clip
// comes over the network, then hovers each gallery card in turn for `dwellMs`
// (1500 by default) and records how long the card took to get its `live`
// class. A card that is still not live when the pointer moves on is a miss.
// It reports rather than passes: the result depends on the connection, so
// compare two arms on the same machine one after the other.
//
// The clips come from CloudFront whichever page is loaded, so a dev server
// and the live site measure the same downloads.

import { launchFirefox } from './browser.mjs'

const url = process.argv[2] ?? 'https://videoskillet.com/'
const dwell = Number(process.argv[3] ?? 1500)

const browser = await launchFirefox()
const page = await browser.newPage()
await page.setViewport({ width: 1400, height: 950 })
await page.goto(url, { waitUntil: 'load' })
await page.evaluate(() => {
  window.hoverLog = new Map()
  for (const card of document.querySelectorAll('.demo')) {
    new MutationObserver(() => {
      const entry = window.hoverLog.get(card)
      if (entry === undefined) {
        return
      }
      if (card.classList.contains('loading')) {
        entry.loading = true
      }
      if (card.classList.contains('live') && entry.live === undefined) {
        entry.live = performance.now() - entry.at
      }
    }).observe(card, { attributes: true, attributeFilter: ['class'] })
  }
})

const cards = await page.$$('.demo')
const rows = []
for (const [i, card] of cards.entries()) {
  await card.scrollIntoView()
  const box = await card.boundingBox()
  await page.evaluate(i => {
    const card = document.querySelectorAll('.demo')[i]
    window.hoverLog.set(card, { at: performance.now() })
  }, i)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3, {
    steps: 4,
  })
  await new Promise(resolve => setTimeout(resolve, dwell))
  rows.push(
    await page.evaluate(i => {
      const card = document.querySelectorAll('.demo')[i]
      const entry = window.hoverLog.get(card)
      return {
        clip: card.querySelector('video').dataset.src.split('/').pop(),
        live: entry.live,
        loading: entry.loading === true,
      }
    }, i),
  )
}
await browser.close()

for (const row of rows) {
  const ms = row.live === undefined ? 'MISS' : `${Math.round(row.live)}ms`
  console.log(`${ms.padStart(7)}  ${row.loading ? 'bar ' : '    '} ${row.clip}`)
}
const times = rows
  .filter(row => row.live !== undefined)
  .map(row => row.live)
  .sort((a, b) => a - b)
const median = times.length > 0 ? Math.round(times[times.length >> 1]) : '-'
const missed = rows.length - times.length
console.log(
  `${missed} of ${rows.length} missed at ${dwell}ms, median start ${median}ms`,
)
