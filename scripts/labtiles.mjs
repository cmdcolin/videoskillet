// Records the tiles of the lab's home page. Each is a few seconds of the
// preset (src/lab/stacks.ts) on the link its tile opens, so a reader who
// presses a tile lands on the look in its picture.
//
//   node scripts/labtiles.mjs <outDir> [--only=eaten,torn] [--origin=http://…]
//                             [--upload]
//
// Writes <id>.mp4 and a contact sheet to <outDir>, and each clip's first frame
// to public/lab/stacks/<id>.webp, which is the still under the clip. Only the
// still is committed: `--upload` syncs the clips to the bucket's
// videoskillet/lab-stacks/ prefix, which is public. `--only= --upload` records
// nothing and uploads the clips already in <outDir>.
//
// It starts its own astro dev server unless `--origin` names one. The engine is
// stepped by hand on a take's clock, and a clip that gets ahead of it is paused,
// so a busy machine makes the run longer and the recording still moves at its
// own speed. Seeking the clips a frame at a time would be exact and takes 300 ms
// a frame.

import { launchFirefox } from './browser.mjs'
import { publishFolder } from './bucket.mjs'
import { startDevServer } from './devserver.mjs'
import { flag, sleep } from './harness.mjs'

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const FPS = 30
const SECONDS = 3
const WIDTH = 720
const HEIGHT = 540
// Long enough for a feedback loop to fill the screen.
const WARM_FRAMES = 120
const STILLS = 'public/lab/stacks'

const outDir = process.argv[2]
if (outDir === undefined || outDir.startsWith('--')) {
  console.error(
    'usage: node scripts/labtiles.mjs <outDir> [--only=] [--upload]',
  )
  process.exit(1)
}
const only = flag('only', null)?.split(',') ?? null
mkdirSync(outDir, { recursive: true })
mkdirSync(STILLS, { recursive: true })

const given = flag('origin', null)
const recording = only?.join('') !== ''
const server = given === null && recording ? await startDevServer(5412) : null
const origin = given ?? server?.url

// Starting the browser takes longer than recording a tile, and one browser
// wedges after a few pages (docs/DEVELOPMENT.md › Browser harness traps).
const PER_BROWSER = 3

const launch = () =>
  launchFirefox({
    headless: true,
    autoplay: true,
    defaultViewport: null,
    args: ['--width=1440', '--height=900'],
  })

const record = async (browser, tile) => {
  const dir = mkdtempSync(join(tmpdir(), 'labtile-'))
  const page = await browser.newPage()
  try {
    await page.evaluateOnNewDocument(() => {
      let state = 11
      Math.random = () => {
        state = (state * 1664525 + 1013904223) >>> 0
        return state / 2 ** 32
      }
      window.tileVideos = []
      const make = document.createElement.bind(document)
      document.createElement = (name, options) => {
        const el = make(name, options)
        if (name === 'video') window.tileVideos.push(el)
        return el
      }
    })
    await page.goto(`${origin}/lab/${tile.hash}`, {
      waitUntil: 'domcontentloaded',
    })
    // A picture on the set, and every clip the experiment plays running.
    for (let i = 0; ; i++) {
      const up = await page.evaluate(
        () =>
          window.vf !== undefined &&
          window.tileVideos
            .filter(v => v.src !== '')
            .every(v => v.readyState >= 3 && v.currentTime > 0),
      )
      if (up && i > 6) break
      if (i > 60) throw new Error(`${tile.id}: the picture did not come up`)
      await sleep(400)
    }
    await sleep(800)
    await page.evaluate(async () => {
      const { vf } = window
      vf.pauseLoop()
      await new Promise(r => setTimeout(r, 300))
      vf.startTake({ fps: 60, seed: 7 })
      for (const v of window.tileVideos) {
        v.tileFrom = v.currentTime
        // The slowest a browser plays.
        v.playbackRate = 0.25
      }
    })
    // Two engine frames for each frame of the clip, in batches short enough for
    // one reply.
    const run = (from, count, keep) =>
      page.evaluate(
        async ({ from, count, keep, w, h, fps }) => {
          const { vf } = window
          const out = []
          for (let i = from; i < from + count; i += 2) {
            for (const v of window.tileVideos)
              if (v.currentTime > v.tileFrom + i / 2 / fps) v.pause()
              else void v.play().catch(() => {})
            vf.step()
            vf.step()
            // Reading a frame back also keeps the queue from running ahead.
            const px = await vf.readFrame()
            if (!keep) continue
            const rows = 480
            const cols = px.length / 4 / rows
            const full = new OffscreenCanvas(cols, rows)
            full
              .getContext('2d')
              .putImageData(
                new ImageData(new Uint8ClampedArray(px.buffer), cols, rows),
                0,
                0,
              )
            const small = new OffscreenCanvas(w, h)
            const to = small.getContext('2d')
            to.imageSmoothingQuality = 'high'
            to.drawImage(full, 0, 0, w, h)
            const blob = await small.convertToBlob({
              type: 'image/jpeg',
              quality: 0.95,
            })
            const bytes = new Uint8Array(await blob.arrayBuffer())
            const thumb = new OffscreenCanvas(64, 48)
            const mini = thumb.getContext('2d')
            mini.imageSmoothingQuality = 'high'
            mini.drawImage(small, 0, 0, 64, 48)
            out.push({
              jpg: btoa(
                Array.from(bytes, b => String.fromCharCode(b)).join(''),
              ),
              detail: (await thumb.convertToBlob({ type: 'image/jpeg' })).size,
            })
          }
          return out
        },
        { from, count, keep, w: WIDTH, h: HEIGHT, fps: FPS },
      )
    for (let i = 0; i < WARM_FRAMES; i += 30) await run(i, 30, false)
    const shots = []
    for (let i = 0; i < SECONDS * 60; i += 30)
      shots.push(...(await run(WARM_FRAMES + i, 30, true)))
    // The loop starts on its most detailed frame, so the still is never a dark
    // one and the clip starts where the still is. The detail is the size of a
    // thumbnail's jpeg, because snow averages away in a thumbnail and would win
    // at full size.
    const best = shots.reduce(
      (k, shot, i) => (shot.detail > shots[k].detail ? i : k),
      0,
    )
    for (const [n, { jpg }] of [
      ...shots.slice(best),
      ...shots.slice(0, best),
    ].entries())
      writeFileSync(
        join(dir, `${String(n).padStart(4, '0')}.jpg`),
        Buffer.from(jpg, 'base64'),
      )
    const frames = ['-framerate', String(FPS), '-i', join(dir, '%04d.jpg')]
    const ffmpeg = (...args) =>
      execFileSync('ffmpeg', ['-v', 'error', '-y', ...args])
    ffmpeg(
      ...frames,
      ...['-c:v', 'libx264', '-preset', 'slow', '-crf', '29', '-an'],
      ...['-pix_fmt', 'yuv420p', '-movflags', '+faststart'],
      join(outDir, `${tile.id}.mp4`),
    )
    ffmpeg(
      ...['-i', join(dir, '0000.jpg'), '-c:v', 'libwebp', '-quality', '72'],
      join(STILLS, `${tile.id}.webp`),
    )
    ffmpeg(
      ...frames,
      ...['-vf', 'select=not(mod(n\\,18)),scale=320:-1,tile=5x1'],
      ...['-frames:v', '1', join(outDir, `${tile.id}.sheet.tmp.jpg`)],
    )
    console.log(`${tile.id} ok`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
    await page.close().catch(() => {})
  }
}

// The home page's own tiles and links.
const tilesOnPage = async () => {
  const browser = await launch()
  const page = await browser.newPage()
  await page.goto(`${origin}/lab/`, { waitUntil: 'domcontentloaded' })
  let tiles = []
  for (let i = 0; i < 60 && tiles.length === 0; i++) {
    await sleep(400)
    tiles = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[data-tile]'), a => ({
        id: a.dataset.tile,
        hash: a.hash,
      })),
    )
  }
  await browser.close()
  if (tiles.length === 0) throw new Error('no tiles on the home page')
  return tiles
}

let failed = 0
const wanted = recording
  ? (await tilesOnPage()).filter(t => only?.includes(t.id) ?? true)
  : []
for (let i = 0; i < wanted.length; i += PER_BROWSER) {
  const browser = await launch()
  for (const tile of wanted.slice(i, i + PER_BROWSER))
    await record(browser, tile).catch(e => {
      failed++
      console.log(`${tile.id} FAIL ${String(e).slice(0, 200)}`)
    })
  await browser.close()
}
server?.close()

if (process.argv.includes('--upload')) {
  if (failed > 0) throw new Error('some tiles failed, so nothing was uploaded')
  publishFolder(outDir, 's3://myloveydove.com/videoskillet/lab-stacks/')
}
process.exitCode = failed > 0 ? 1 : 0
