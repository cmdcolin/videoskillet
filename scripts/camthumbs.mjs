// The still on each of the camera page's look tiles: the page's own picture a
// few seconds after the look goes up, cropped square.
//
// No phone is involved. The page's camera is the cat in `public/sample.jpg` on
// a canvas, standing in for getUserMedia, and the mix tab's second picture is
// `public/sample-b.jpg` panning, encoded to an mp4 with ffmpeg and handed to
// the page's own file picker.
//
// Usage: node scripts/camthumbs.mjs [--shots=<folder>] [--skip-thumbs]
//          [--only=look,look]
//   needs Firefox Nightly, ffmpeg and ImageMagick. Starts its own astro dev
//   server. The Firefox window has to stay uncovered: a covered one stops
//   delivering camera frames.
//   `--shots` also saves the page at a phone's size and a desktop's, to check
//   the strip. `--skip-thumbs` takes those shots alone.

import { launchFirefox } from './browser.mjs'
import { startDevServer } from './devserver.mjs'
import { flag, sleep as settle } from './harness.mjs'

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const shots = flag('shots', null)
const skipThumbs = process.argv.includes('--skip-thumbs')
const only = flag('only', null)?.split(',') ?? null
const PORT = 5311
const APP = `http://127.0.0.1:${PORT}`
const THUMBS = 'public/camthumbs'
const SHELF_TABS = ['feedback', 'tape', 'signal', 'scan', 'bent']

// Stills are staged outside `public/`, since a write there reloads the page.
const dir = mkdtempSync(join(tmpdir(), 'camthumbs-'))
const clip = join(dir, 'clip.mp4')
if (shots !== null) mkdirSync(shots, { recursive: true })
execFileSync('ffmpeg', [
  ...['-v', 'error', '-loop', '1', '-i', 'public/sample-b.jpg', '-t', '6'],
  '-vf',
  "scale=1440:-2,zoompan=z='1.15':x='(iw-iw/1.15)*(0.5+0.5*sin(on/40))':y='(ih-ih/1.15)/2':d=1:s=960x540:fps=30,format=yuv420p",
  ...['-c:v', 'libx264', '-y', clip],
])

const server = await startDevServer(PORT, { path: '/cam/' })
const browser = await launchFirefox({
  prefs: { 'media.navigator.permission.disabled': true },
})
const page = await browser.newPage()
page.on('pageerror', err =>
  console.log('[pageerror]', String(err).slice(0, 300)),
)
await page.evaluateOnNewDocument(src => {
  const devices = navigator.mediaDevices ?? {}
  devices.getUserMedia = async () => {
    const img = new Image()
    img.src = src
    await img.decode()
    const c = document.createElement('canvas')
    c.width = 720
    c.height = 1280
    const g = c.getContext('2d')
    const h = c.height * 1.06
    // The upright part of the photo the cat sits in, drawn low enough to keep
    // the cap in the square, with the photo's top row stretched over the gap.
    // It is drawn backwards because the page mirrors a front camera.
    const cut = { x: 60, w: 360 }
    const w = h * (cut.w / img.height)
    const top = 105
    g.translate(c.width, 0)
    g.scale(-1, 1)
    const t0 = performance.now()
    const tick = () => {
      const t = (performance.now() - t0) / 1000
      const x = -(w - c.width) * (0.5 + 0.25 * Math.sin(t * 0.7))
      g.drawImage(img, cut.x, 0, cut.w, 1, x, 0, w, top)
      g.drawImage(img, cut.x, 0, cut.w, img.height, x, top, w, h)
    }
    // A timer, because Firefox throttles rAF in an occluded window.
    setInterval(tick, 33)
    return c.captureStream(30)
  }
}, `${APP}/sample.jpg`)

const phone = () =>
  page.setViewport({
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  })
const desktop = () =>
  page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 })

// Clicks from inside the page, tried again when the dev server reloads it.
const act = async (fn, arg) => {
  for (let i = 0; i < 30; i++) {
    const done = await page.evaluate(fn, arg).catch(() => false)
    if (done) return
    await settle(500)
  }
  throw new Error(`nothing to click for ${arg}`)
}
const click = selector =>
  act(sel => {
    const el = document.querySelector(sel)
    el?.click()
    return el !== null
  }, selector)
const tab = name =>
  act(n => {
    const el = [...document.querySelectorAll('button[role="tab"]')].find(
      b => b.textContent === n,
    )
    el?.click()
    return el !== undefined
  }, name)
const open = async () => {
  await page.goto(`${APP}/cam/`, { waitUntil: 'networkidle0' })
  await page.waitForSelector('xpath/.//button[text()="Start camera"]', {
    timeout: 60000,
  })
  await page.addStyleTag({
    content: 'astro-dev-toolbar { display: none !important; }',
  })
  await page.waitForSelector('nav[aria-label="Presets"]', { timeout: 30000 })
  await page.waitForFunction(
    () => {
      const stage = document.querySelector('main')?.innerText ?? ''
      const start = [...document.querySelectorAll('button')].find(
        b => b.textContent === 'Start camera',
      )
      start?.click()
      return (
        start === undefined &&
        !stage.includes('Starting the camera') &&
        !stage.includes('single frame')
      )
    },
    { timeout: 60000, polling: 500 },
  )
  await settle(2500)
}
const dragUp = async (name, px) => {
  await page.evaluate(
    n =>
      document
        .querySelector(`[data-look="${n}"]`)
        ?.scrollIntoView({ inline: 'center', block: 'nearest' }),
    name,
  )
  await settle(400)
  const box = await (await page.$(`[data-look="${name}"]`)).boundingBox()
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(x, y - (px * i) / 12)
    await settle(16)
  }
  await page.mouse.up()
}

// Looks whose fault comes and goes, so one frame can miss it. Each is shot
// several times and keeps the frame furthest from the plain picture.
const INTERMITTENT = new Set([
  'verticalHoldGone',
  'ignitionStorm',
  'shadowLadder',
  'runaway',
  'burnthrough',
  'powerOn',
  'channelChange',
  'degauss',
  'transmissionFault',
  'servoHunt',
])
const BURST = 8

const distance = (a, b) => {
  const said = (() => {
    try {
      return execFileSync(
        'magick',
        ['compare', '-metric', 'RMSE', a, b, 'null:'],
        { stdio: ['ignore', 'pipe', 'pipe'] },
      ).toString()
    } catch (e) {
      // `compare` exits 1 when the two differ, with the metric on stderr.
      return String(e.stderr)
    }
  })()
  return Number(/\(([\d.e-]+)\)/.exec(said)?.[1] ?? 0)
}

const thumb = async name => {
  const canvas = await page.$('canvas')
  const waiting = await page.evaluate(() =>
    [...document.querySelectorAll('span')].some(
      s => s.textContent === 'tap to fire',
    ),
  )
  if (waiting) await canvas.click()
  const burst = INTERMITTENT.has(name)
  const plain = join(dir, 'normal.png')
  const frames = []
  for (let i = 0; i < (burst ? BURST : 1); i++) {
    await settle(burst ? (waiting ? 180 : 550) : waiting ? 500 : 0)
    const path = join(dir, `${name}-${i}.png`)
    await canvas.screenshot({ path })
    frames.push(path)
  }
  const raw = burst
    ? frames
        .map(path => ({ path, far: distance(path, plain) }))
        .reduce((best, f) => (f.far > best.far ? f : best)).path
    : frames[0]
  execFileSync('magick', [
    raw,
    ...['-gravity', 'north', '-crop', '100%x75%+0+0', '+repage'],
    ...['-gravity', 'center', '-extent', '%[fx:min(w,h)]x%[fx:min(w,h)]'],
    ...['-resize', '192x192', '-quality', '80'],
    join(dir, name === 'normal' ? 'normal.webp' : `${name}.webp`),
  ])
  if (name === 'normal') execFileSync('cp', [raw, plain])
}

const looksOnStrip = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('nav[aria-label="Presets"] [data-look]')]
      .map(e => e.dataset.look)
      .filter(n => n !== 'normal'),
  )
const shootStrip = async () => {
  const wanted = (await looksOnStrip()).filter(
    n => only === null || only.includes(n),
  )
  for (const name of wanted) {
    await click(`[data-look="${name}"]`)
    await settle(2600)
    await thumb(name)
    console.log(`thumb ${name}`)
  }
}
const seen = key =>
  page.evaluate(k => {
    localStorage.setItem(k, '1')
  }, key)
const shoot = name =>
  shots === null
    ? Promise.resolve()
    : page.screenshot({ path: join(shots, `${name}.png`) })

let failed
try {
  await phone()
  await open()
  await seen('videoskillet_cam_hint_seen')
  if (!skipThumbs) {
    await page.addStyleTag({
      content:
        '[class*="switches"],[class*="zoom"],[class*="badges"],[class*="flash"],[class*="tip"],[class*="firstHint"]{opacity:0 !important}',
    })
    await click('[data-look="normal"]')
    await settle(1500)
    await thumb('normal')
    for (const shelf of SHELF_TABS) {
      await tab(shelf)
      await settle(300)
      await shootStrip()
    }
    await click('[data-look="normal"]')
    // A clip on B opens the mix tab behind the mixer.
    const input = await page.$('input[type=file]')
    await input.uploadFile(clip)
    await settle(3000)
    await click('button[aria-label="back to the presets"]')
    await tab('mix')
    await settle(300)
    await shootStrip()
    execFileSync('sh', ['-c', `cp ${dir}/*.webp ${THUMBS}/`])
    await settle(1500)
  }
  if (shots !== null) {
    await open()
    await click('[data-look="normal"]')
    await tab('tape')
    await click('[data-look="pictureSearch"]')
    await settle(2500)
    await shoot('tip')
    await dragUp('trackingBand', 45)
    await settle(2500)
    await shoot('blend')
    await tab('feedback')
    await settle(1200)
    await shoot('feedback')
    await desktop()
    await open()
    await click('[data-look="normal"]')
    await tab('signal')
    await click('[data-look="scrambledChannel"]')
    await settle(2500)
    await shoot('desktop')
  }
  await page.evaluate(() => window.vf?.destroy())
} catch (e) {
  failed = e
} finally {
  await browser.close()
  server.close()
  rmSync(dir, { recursive: true })
}
if (failed !== undefined) throw failed
