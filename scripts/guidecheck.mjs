// Layout check for the docs site: load every built guide page at a desktop and
// a phone width, screenshot it, and fail if anything but a deliberate scroll
// container is wider than the viewport.
//
// Usage: node scripts/guidecheck.mjs [distDir] [outDir]
//   distDir defaults to dist — run `pnpm guide` first.
//   outDir defaults to /tmp/guidecheck.
//
// Served over http rather than opened over file://, because every link and
// figure in the guide is site-absolute: a page opened off the filesystem looks
// for `/guide/img/…` at the root of it and measures a page with no diagrams in
// it.
//
// The phone arm is the one worth running. The desktop layout has slack in it;
// 390px does not, and the things that break there — a nav row that wraps three
// deep, a two-column table crushed to two words a line — are invisible on a
// laptop.
//
// The run also opens each route behind a tab and measures it, because a browser
// never lays out a folded panel. Those clicks are the only check the tab script
// gets.

import puppeteer from 'puppeteer-core'

import { FIREFOX } from './browser.mjs'
import { serveDist } from './static.mjs'

import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const [distArg = 'dist', outArg = '/tmp/guidecheck'] = process.argv.slice(2)
const root = resolve(distArg)
const dir = join(root, 'guide')
const out = resolve(outArg)
const PORT = 8098
mkdirSync(out, { recursive: true })

// A retired address builds to a stub that sends the browser elsewhere, so there
// is no page of ours to measure behind it.
const isRedirect = file =>
  readFileSync(file, 'utf8').includes('http-equiv="refresh"')

// Whatever the builder emitted, so a page added to the guide is covered here
// without being named twice. Each one is a directory with an index in it, apart
// from the guide's own front page, which is the directory they all sit in.
const pages = [
  { name: 'index', path: '/guide/' },
  ...readdirSync(dir, { withFileTypes: true })
    .filter(e => {
      const file = join(dir, e.name, 'index.html')
      return e.isDirectory() && existsSync(file) && !isRedirect(file)
    })
    .map(e => ({ name: e.name, path: `/guide/${e.name}/` })),
]

const WIDTHS = [
  { name: 'desktop', width: 1352, height: 900 },
  { name: 'phone', width: 390, height: 844 },
]

const server = await serveDist(root, PORT)
const browser = await puppeteer.launch({
  browser: 'firefox',
  executablePath: FIREFOX,
  headless: true,
})
const page = await browser.newPage()

const measure = () =>
  page.evaluate(() => {
    const de = document.documentElement
    // Content wider than the viewport is fine inside something that scrolls
    // on purpose — a table wrapper, a code block, the nav row. Anywhere else
    // it is the page itself overflowing, which is the thing worth failing on.
    const scroller = el => el.closest('.tablewrap, pre, .pages, .toc')
    const over = [...document.querySelectorAll('body *')]
      .filter(
        el =>
          scroller(el) === null &&
          el.getBoundingClientRect().right > innerWidth + 1,
      )
      .map(el => `${el.tagName.toLowerCase()}.${el.className || '-'}`)
    const wraps = [...document.querySelectorAll('.tablewrap')]
    return {
      scrollW: de.scrollWidth,
      clientW: de.clientWidth,
      docH: de.scrollHeight,
      over: [...new Set(over)].slice(0, 6),
      wraps: wraps.length,
      // leaky: escaping the viewport rather than clipping, which defeats the
      // point of the wrapper. scrolling: has more to show, as intended.
      leaky: wraps.filter(w => w.getBoundingClientRect().right > innerWidth + 1)
        .length,
      scrolling: wraps.filter(w => w.scrollWidth > w.clientWidth + 1).length,
    }
  })

const report = (vp, name, m) => {
  const overflow = m.scrollW > m.clientW + 1 || m.over.length > 0 || m.leaky > 0
  console.log(
    `${overflow ? 'OVERFLOW' : '   ok   '} ${vp.name.padEnd(7)} ${name.padEnd(17)} ` +
      `scrollW=${m.scrollW} clientW=${m.clientW} h=${m.docH} ` +
      `tables=${m.scrolling}/${m.wraps} scrolling` +
      (m.leaky > 0 ? ` LEAKY=${m.leaky}` : '') +
      (m.over.length > 0 ? ` :: ${m.over.join(', ')}` : ''),
  )
  return overflow
}

let bad = 0
let dead = 0
for (const vp of WIDTHS) {
  await page.setViewport({ width: vp.width, height: vp.height })
  for (const p of pages) {
    await page.goto(`http://localhost:${PORT}${p.path}`, { waitUntil: 'load' })
    await new Promise(r => setTimeout(r, 250))
    if (report(vp, p.name, await measure())) bad++
    await page.screenshot({ path: `${out}/${vp.name}-${p.name}.png` })

    // A route behind a tab sits in the markup with no layout of its own, so the
    // measurement above covers only the route the page opens with. Opening each
    // of the others brings a wide table or a long line inside one of them into
    // view, which is the kind of thing the phone arm is here to catch.
    const tabs = await page.$$('.tab')
    for (const [i, tab] of tabs.entries()) {
      if (i === 0) continue
      const label = await tab.evaluate(el => el.textContent.trim())
      await tab.click()
      await new Promise(r => setTimeout(r, 150))
      // The click is also the only check site/scripts/tabs.js gets. When that
      // script does not run, the panel stays folded, every route after the
      // first is unreachable, and the page shows nothing to say so.
      const opened = await tab.evaluate(
        el => !document.getElementById(el.getAttribute('aria-controls')).hidden,
      )
      if (!opened) {
        dead++
        console.log(
          `DEAD TAB ${vp.name.padEnd(7)} ${p.name} ▸ ${label} — it stayed folded`,
        )
      }
      if (report(vp, `${p.name} ▸ ${label}`, await measure())) bad++
      await page.screenshot({ path: `${out}/${vp.name}-${p.name}-tab${i}.png` })
    }
  }
}
await browser.close()
server.close()
console.log(
  bad === 0
    ? `\nno horizontal overflow — shots in ${out}`
    : `\n${bad} page/width pair(s) overflow — shots in ${out}`,
)
if (dead > 0) console.log(`${dead} tab(s) did not open`)
process.exit(bad === 0 && dead === 0 ? 0 : 1)
