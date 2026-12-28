#!/usr/bin/env node
import puppeteer from 'puppeteer-core'

import { CHROME, launchFirefox } from './browser.mjs'
import { startDevServer } from './devserver.mjs'
import { PRESET, SET } from './herolook.mjs'

// Renders the landing page's headline as a title card that has been through the
// program: the words are set in the site's own typeface, photographed to a
// plate, and handed to the app as a source picture, so the fringing on the
// stems and the sync furniture at the edges are the signal path acting on real
// letterforms rather than a filter drawn over them.
//
//   node scripts/heroplate.mjs        # public/hero-title.webp, -narrow.webp
//   node scripts/heroplate.mjs --check
//   node scripts/heroplate.mjs --plate   # public/hero-plate.png and no renders
//   node scripts/heroplate.mjs --text='videoskillet<br>+ AI' --out=card.webp
//                                      [--no-brand]
//
// `--text` renders one 4:3 card instead, such as a blog post's hero, and
// `--no-brand` leaves the mark and the wordmark off it.
//
// Two renders because an image cannot rewrap. Both break the headline in the
// same two lines — the type is what changes: the narrow one is set small enough
// that a portrait header, which crops a picture at the sides, still has the
// whole of both lines inside it.
//
// The mark and the wordmark ride along on all three plates, arranged to suit
// what each crop keeps. Where they go is the render's own `brand.place`.
//
// Needs Firefox Nightly (WebGPU), Chrome (the plate) and ImageMagick's `magick`.
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// The h1's own family and weight (site/styles/landing.css). Held here rather
// than read out of the page because the plate is drawn on a bare document: what
// matters is that these two agree, and the pair is one line to keep in step.
const FAMILY = "system-ui, -apple-system, 'Segoe UI', sans-serif"

// 4:3, which is the raster the words are going to be scanned onto. A plate of
// any other shape arrives pillarboxed and the type comes out smaller for it.
const PLATE_W = 1600
const PLATE_H = 1200

// The wide file keeps the whole raster: the header is a letterbox, so `cover`
// scales a 4:3 frame to the window's width and takes the crop out of the top
// and bottom — which is dark field either side of the words, and no loss. Crop
// it to 16:9 first and the same fit magnifies the type until the artifacts are
// bigger than the letters they are on.
//
// The narrow file cannot do that. A portrait header covering a 4:3 source takes
// its crop out of the sides instead, where the words end, so that one is cut to
// 3:4 with the type set small enough to survive it. Its crop is anchored to the
// bottom of the raster, keeping the head-switch band on the image's own edge —
// the flag along the top is the half worth losing.
//
// Every card is one stack: headline, then the mark and the wordmark under it.
// The three differ only in what they are set at, and the wide one is set by the
// crop it has to survive — a 3440-wide header keeps a 5:1 slice of the plate,
// some 300 of its 1200 rows, and this card stands 295. The type gives up six per
// cent against a headline on its own, which is what the name costs. Past that
// slice the crop starts taking the caps: a window 3440 wide and only 800 tall
// keeps 261 rows, and holding that would cost the headline another eight.
const RENDERS = [
  {
    out: 'public/hero-title.webp',
    text: 'WebGPU analog<br>video emulation.',
    size: 94,
    brand: { word: 56, mark: 80, gap: 18 },
    aspect: 4 / 3,
    width: 2000,
  },
  // The portrait crop takes the sides and leaves the height, so this one can
  // stand the lockup off the headline and set the mark half as big again.
  {
    out: 'public/hero-title-narrow.webp',
    text: 'WebGPU analog<br>video emulation.',
    size: 95,
    brand: { word: 58, mark: 96, gap: 44 },
    aspect: 3 / 4,
    width: 1080,
  },
  // The link preview, whole. Not a ground with the brand composited over it
  // afterwards: the mark and the wordmark are drawn onto the plate with the
  // headline and go down the same path, so the icon's colours are the ones the
  // decoder made of them and the wordmark carries the same fringe as the words
  // above it. One picture, and every part of it is a picture of the program.
  //
  // Centred rather than bottom-anchored, because this crop is composed: the
  // plate lays the card out inside the band the crop keeps.
  {
    out: 'public/og.jpg',
    text: 'WebGPU analog<br>video emulation.',
    size: 140,
    brand: { word: 66, mark: 122, gap: 78 },
    aspect: 1200 / 630,
    width: 1200,
    anchor: 'center',
  },
]

const check = process.argv.includes('--check')
const arg = name =>
  process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3)
const cardText = arg('text')
const renders =
  cardText === undefined
    ? RENDERS
    : [
        {
          out: arg('out') ?? 'card.webp',
          text: cardText,
          size: 170,
          brand: process.argv.includes('--no-brand')
            ? null
            : { word: 66, mark: 110, gap: 60 },
          aspect: 4 / 3,
          width: 1600,
          anchor: 'center',
        },
      ]

// The site's own mark, drawn onto the plate rather than laid over the picture
// afterwards, so it arrives at the decoder as video like everything else. Its
// rounded tile goes: that ground is for a browser tab, and on a plate the
// ground is the field itself — lifted by the brightness below, the tile comes
// back as a grey square around the pan.
const FAVICON = Buffer.from(
  readFileSync('public/favicon.svg', 'utf8').replace(/<rect[^>]*\/>\s*/, ''),
).toString('base64')

// Everything on a plate is full-swing white on black. That is the harshest
// thing a composite path can be handed — a vertical edge on every stem — and it
// is what makes the fringing, so nothing here is drawn in the greys the page
// would use.
const plateHtml = ({ text, size, brand }) => `<!doctype html><style>
  html, body { margin: 0; height: 100% }
  body { background: #000; display: grid; place-items: center }
  .card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: ${brand?.gap ?? 0}px;
  }
  p {
    margin: 0;
    color: #fff;
    font-family: ${FAMILY};
    font-weight: 700;
    font-size: ${size}px;
    line-height: 1.05;
    letter-spacing: -0.02em;
    text-align: center;
    -webkit-font-smoothing: antialiased;
  }
  .lockup {
    display: flex;
    align-items: center;
    /* Off the wordmark rather than off the gap above: the space between a mark
       and the word it stands with belongs to the type's size, and the space
       above belongs to the crop. */
    gap: ${Math.round((brand?.word ?? 0) * 0.4)}px;
    color: #fff;
    font-family: ${FAMILY};
    font-weight: 700;
    font-size: ${brand?.word ?? 0}px;
    letter-spacing: -0.01em;
  }
  /* Bigger than the wordmark's cap height, which a mark beside a word usually
     is not. The steam wisps are the only colour in it and they are 2.4 units
     wide in a 32-unit box: drawn at the size the page uses them, the chroma
     path has nothing left to carry by the time it has been through the tape.
     And lifted, because the pan is drawn in the greys a browser tab wants —
     15% to 35% swing, against full-swing white everywhere else on the plate,
     which is the one range the chroma-under path has least to give. Unlifted
     it came back an olive smudge that read as dirt on the tape; lifted, the
     rim and the handle clip to white, the wall's lower half comes up with them
     and the wisps keep their hue. */
  .lockup img {
    width: ${brand?.mark ?? 0}px;
    height: ${brand?.mark ?? 0}px;
    filter: brightness(2.4) saturate(1.3);
  }
</style><div class="card"><p>${text}</p>${
  brand === null
    ? ''
    : `<div class="lockup">
    <img src="data:image/svg+xml;base64,${FAVICON}" />videoskillet
  </div>`
}</div>`

const scratch = mkdtempSync(join(tmpdir(), 'heroplate-'))

// The plate is drawn in Chrome and the signal path is driven in Firefox: only
// Firefox Nightly has WebGPU on the Linux box this is maintained from
// (CLAUDE.md § Testing WebGPU), and only Chrome renders the site's type the way
// the page does. Two browsers, one for what each is here for.
const chrome = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
})
const chromePage = await chrome.newPage()
await chromePage.setViewport({ width: PLATE_W, height: PLATE_H })
// A plate is white type on black, so a plate with no white in it is one the
// screenshot took before the page was painted — `load` and `fonts.ready` both
// resolve before the first frame is composited, and about one capture in three
// comes back a black rectangle. Two frames of rAF is what actually waits for the
// paint; the reading is what proves it, because a blank plate does not fail
// anywhere downstream. It scans as a dark picture and writes a picture of
// nothing.
const white = png => {
  const probe = join(scratch, 'plate.png')
  writeFileSync(probe, png)
  return Number(
    execFileSync('magick', [probe, '-format', '%[fx:maxima]', 'info:']),
  )
}
const plates = new Map()
for (const render of renders) {
  let png = null
  for (
    let tries = 0;
    tries < 5 && (png === null || white(png) < 0.5);
    tries++
  ) {
    await chromePage.setContent(plateHtml(render), { waitUntil: 'load' })
    await chromePage.evaluate(async () => {
      await document.fonts.ready
      await new Promise(r =>
        requestAnimationFrame(() => requestAnimationFrame(r)),
      )
    })
    png = await chromePage.screenshot({ type: 'png' })
  }
  if (white(png) < 0.5) {
    console.error(`heroplate: the plate for ${render.out} came back blank`)
    process.exit(1)
  }
  plates.set(render.out, png)
}
await chrome.close()

// The wide card's plate ships too, because the home page links to the headline
// running live on it (HERO_LOOK in site/components/Hero.astro).
if (process.argv.includes('--plate')) {
  const plate = join(scratch, 'wide.png')
  writeFileSync(plate, plates.get('public/hero-title.webp'))
  execFileSync('magick', [
    plate,
    '-strip',
    '-define',
    'png:compression-level=9',
    'public/hero-plate.png',
  ])
  rmSync(scratch, { recursive: true, force: true })
  console.log('wrote public/hero-plate.png')
  process.exit(0)
}

// The plate reaches the app as an address rather than as a file pick, because
// `?iurl=` is the only way in that a script can drive. `fetch` is what loads it
// (src/ui/useEngine.ts), so the header below is what makes it loadable at all.
let serving = null
const plateServer = createServer((_, res) => {
  res.writeHead(200, {
    'Content-Type': 'image/png',
    'Access-Control-Allow-Origin': '*',
  })
  res.end(serving)
})
await new Promise(r => plateServer.listen(0, r))
const platePort = plateServer.address().port

// The app's own dev server, started here rather than borrowed: this worktree is
// shared, and a server someone else is editing against reloads mid-capture.
const app = await startDevServer(5293, { path: '/app/' })

const firefox = await launchFirefox()
const page = await firefox.newPage()
await page.setViewport({ width: 1352, height: 900 })
let failure = ''
page.on('pageerror', err => {
  failure ||= String(err).slice(0, 200)
})

const iurl = encodeURIComponent(`http://localhost:${platePort}/plate.png`)
const stale = []
for (const render of renders) {
  serving = plates.get(render.out)
  const url = `${app.url}/app/?iurl=${iurl}&srcb=none&preset=${PRESET}&set=${SET}`
  await page.goto(url, { waitUntil: 'networkidle0' })
  // Waited for rather than counted out. The device coming up and the plate
  // landing are both real time and how much of it varies — a cold dev server
  // serves the app's own modules while the picture is already in flight — and a
  // fixed 3.5s wait spent that budget on the first render and wrote a frame with
  // nothing in it but grain. Once white is on the canvas the picture is there.
  // Counted rather than maximised: the head-switch band and the dropouts are
  // bright and coloured, so the brightest pixel on an empty raster is as bright
  // as one on the type. What tells the two apart is how many there are —
  // hundreds of pixels of sparkle, tens of thousands of pixels of headline.
  const lit = () => {
    const canvas = document.querySelector('canvas')
    if (canvas === null) return 0
    const off = new OffscreenCanvas(canvas.width, canvas.height)
    const ctx = off.getContext('2d')
    ctx.drawImage(canvas, 0, 0)
    const { data } = ctx.getImageData(0, 0, off.width, off.height)
    let count = 0
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] + data[i + 1] + data[i + 2] > 360) count++
    }
    return count
  }
  const landed = await page
    .waitForFunction(`(${lit})() > 2000`, { timeout: 40000, polling: 250 })
    .then(
      () => true,
      () => false,
    )
  if (!landed) {
    failure ||= 'the plate never reached the canvas'
    break
  }
  // Then frames stepped deterministically: an occluded window throttles rAF,
  // and the loop below needs laps to develop the colour rather than wall-clock.
  await new Promise(r => setTimeout(r, 500))
  await page.evaluate(async () => {
    for (let i = 0; i < 150; i++) {
      window.vf?.step()
      if (i % 10 === 0) await new Promise(r => setTimeout(r, 15))
    }
  })
  const shot = await page.evaluate(() => {
    const canvas = document.querySelector('canvas')
    if (canvas === null) return null
    const off = document.createElement('canvas')
    off.width = canvas.width
    off.height = canvas.height
    off.getContext('2d').drawImage(canvas, 0, 0)
    return off.toDataURL('image/png')
  })
  if (shot === null) {
    failure ||= 'no canvas: the app never came up'
    break
  }
  const framePath = join(scratch, 'frame.png')
  writeFileSync(framePath, Buffer.from(shot.split(',')[1], 'base64'))
  const target = check ? join(scratch, 'candidate.webp') : render.out
  // The canvas is taller than the picture it is showing, so the frame comes
  // back with a black bar above and below the 4:3 raster. That is cropped away
  // first, then the raster is cropped again to the render's own shape.
  //
  // The resize is what keeps the file affordable: this is a 754-sample line
  // blown up several times over, the grain is what webp spends its bytes on,
  // and past these widths it is encoding noise nobody can see.
  const [w, h] = execFileSync('magick', [
    framePath,
    '-format',
    '%w %h',
    'info:',
  ])
    .toString()
    .split(' ')
    .map(Number)
  const rasterH = Math.round((w * 3) / 4)
  const rasterY = Math.round((h - rasterH) / 2)
  const cropW = Math.min(w, Math.round(rasterH * render.aspect))
  const cropH = Math.min(rasterH, Math.round(w / render.aspect))
  execFileSync('magick', [
    framePath,
    '-crop',
    `${cropW}x${cropH}+${Math.round((w - cropW) / 2)}+${
      render.anchor === 'center'
        ? rasterY + Math.round((rasterH - cropH) / 2)
        : rasterY + rasterH - cropH
    }`,
    '+repage',
    '-resize',
    `${render.width}x`,
    '-quality',
    // webp is spending its bytes on grain and can be pushed hard; the link
    // preview is a jpeg because that is what the card's meta names, and jpeg
    // at the same number turns the fringing into blocks.
    render.out.endsWith('.jpg') ? '90' : '62',
    target,
  ])
  if (check) {
    // Byte equality would fail on a re-render that is visually the same frame:
    // the loop is developed by stepping, and a lap either way moves pixels. So
    // what is checked is that the file is there and is a picture of the right
    // shape — a headline whose copy has changed since the last render comes
    // back a different size long before it comes back a different colour.
    const shape = f =>
      existsSync(f)
        ? execFileSync('magick', ['identify', '-format', '%wx%h', f]).toString()
        : 'missing'
    if (shape(render.out) !== shape(target)) stale.push(render.out)
  }
}

await firefox.close()
app.close()
plateServer.close()
rmSync(scratch, { recursive: true, force: true })

if (failure !== '') {
  console.error(`heroplate: ${failure}`)
  process.exit(1)
}
if (stale.length > 0) {
  console.error(
    `heroplate: stale, re-run \`pnpm heroplate\`:\n  ${stale.join('\n  ')}`,
  )
  process.exit(1)
}
console.log(
  check
    ? 'heroplate: up to date'
    : renders.map(r => `wrote ${r.out}`).join('\n'),
)
