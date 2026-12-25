// Can a thumb scroll the lab on a phone, and still play the pads?
//
//   npx astro dev --port 5401
//   node scripts/labtouch.mjs [origin] [story,story] [shots folder] [390x664]
//
// Needs a dev server already running (see docs/DEVELOPMENT.md).
//
// Chrome, for the reason scripts/fatfinger.mjs gives: a coarse pointer and real
// touches both come from CDP. The touches go through the browser's own gesture
// code, which is what decides between a scroll and a drag, so this answers what
// the jsdom tests of src/lab/usePress.ts cannot.
//
// For each story it swipes quickly upward from a grid of points and counts the
// ones that scroll, then drags each pad in view three ways: up after a rest,
// sideways at once, and up at once from the puck. All three have to move the
// pad and leave the page where it was. A hold button has to stay in while the
// finger on it drifts, and let a quick swipe over it scroll. It fails when a
// drag or a button does not.
//
// Nothing here reads the picture, so the page's frames are slowed to about
// seven a second, no clip loads, and the page draws into a texture of
// its own in place of the canvas's: importing either texture is what loses the
// device in headless Chrome on Linux. The screen in the shots is black.

import puppeteer from 'puppeteer-core'

import { CHROME } from './browser.mjs'
import { sleep } from './harness.mjs'

const origin = process.argv[2] ?? 'http://localhost:5401'
const stories = (
  process.argv[3] ?? 'feedback,joystick,camera,audioglitch,magnet,torn'
).split(',')
const shots = process.argv[4]
const [width, height] = (process.argv[5] ?? '390x664').split('x').map(Number)
const SIZE = { width, height }

const browser = await puppeteer.launch({
  browser: 'chrome',
  executablePath: CHROME,
  headless: true,
  args: [
    '--enable-unsafe-webgpu',
    '--enable-features=Vulkan',
    '--use-angle=vulkan',
    '--ignore-gpu-blocklist',
  ],
})

let bad = 0
for (const [i, story] of stories.entries()) {
  const page = await browser.newPage()
  const cdp = await page.createCDPSession()
  await cdp.send('Emulation.setEmulatedMedia', {
    features: [
      { name: 'pointer', value: 'coarse' },
      { name: 'any-pointer', value: 'coarse' },
      { name: 'hover', value: 'none' },
      { name: 'any-hover', value: 'none' },
    ],
  })
  await page.evaluateOnNewDocument(() => {
    window.requestAnimationFrame = f =>
      setTimeout(() => f(performance.now()), 150)
    window.cancelAnimationFrame = id => clearTimeout(id)
    const given = new WeakMap()
    const { configure } = GPUCanvasContext.prototype
    GPUCanvasContext.prototype.configure = function (config) {
      given.set(this, { config, texture: null })
      return configure.call(this, config)
    }
    GPUCanvasContext.prototype.getCurrentTexture = function () {
      const own = given.get(this)
      const { width, height } = this.canvas
      if (own.texture?.width !== width || own.texture.height !== height)
        own.texture = own.config.device.createTexture({
          size: [width, height],
          format: own.config.format,
          usage: (own.config.usage ?? 0) | GPUTextureUsage.RENDER_ATTACHMENT,
        })
      return own.texture
    }
  })
  // Astro's own toolbar floats over the foot of a page on a dev server, and takes
  // the touches there.
  await page.evaluateOnNewDocument(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style')
      style.textContent = 'astro-dev-toolbar { display: none }'
      document.head.append(style)
    })
  })
  await page.setRequestInterception(true)
  page.on('request', r => {
    if (r.resourceType() === 'media') r.abort()
    else r.continue()
  })
  await page.setViewport({ ...SIZE, hasTouch: true, isMobile: true })
  await page.goto(`${origin}/lab/?n=${i}#story=${story}`, {
    waitUntil: 'domcontentloaded',
  })
  const ready = await page
    .waitForFunction(
      () => document.querySelector('[class*=_docs_] button') !== null,
      { timeout: 25_000 },
    )
    .catch(() => null)
  if (ready === null) {
    console.log(`${story}: the panel never opened`)
    bad++
    await page.close()
    continue
  }
  await sleep(500)

  const touch = (type, x, y, at = Date.now()) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      timestamp: at / 1000,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
    })
  // Each touch carries the time it should have happened at, and is sent without
  // waiting for the page to answer the last one, so a busy machine does not slow
  // the finger. A thumb lands for a moment
  // before it swipes, which is what `rest` starts at.
  const drag = async (x, y, dx, dy, { rest = 50, steps = 6, gap = 8 } = {}) => {
    const start = Date.now()
    const sent = [touch('touchStart', x, y, start)]
    await sleep(rest)
    for (let k = 1; k <= steps; k++) {
      sent.push(
        touch(
          'touchMove',
          x + (dx * k) / steps,
          y + (dy * k) / steps,
          start + rest + k * gap,
        ),
      )
      await sleep(gap)
    }
    await Promise.all(sent)
    // Held still at the end, so no page is left gliding into the next drag.
    await sleep(90)
    await touch('touchMove', x + dx, y + dy)
    await touch('touchEnd')
    await sleep(60)
  }
  const scrollY = () => page.evaluate(() => Math.round(window.scrollY))
  const scrollTo = async y => {
    await page.evaluate(to => window.scrollTo(0, to), y)
    await sleep(60)
  }
  const pads = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('[class*=_docs_] [role=slider]')]
        .filter(el => el.tagName === 'DIV')
        .map(el => {
          const r = el.getBoundingClientRect()
          const grip = el
            .querySelector('[data-grip], [class*=puck], [class*=stickBall]')
            ?.getBoundingClientRect()
          return {
            name: el.getAttribute('aria-label'),
            text: el.getAttribute('aria-valuetext'),
            x: r.left,
            y: r.top,
            w: r.width,
            h: r.height,
            grip: grip && {
              x: grip.left + grip.width / 2,
              y: grip.top + grip.height / 2,
            },
          }
        }),
    )

  const first = await page.evaluate(() => {
    const top = s =>
      Math.round(document.querySelector(s)?.getBoundingClientRect().top ?? -1)
    return {
      picture: top('[class*=_stage_]'),
      page: document.documentElement.scrollHeight,
      wide: document.documentElement.scrollWidth,
    }
  })
  const seen = (await pads()).filter(p => p.y >= 0 && p.y + p.h <= SIZE.height)
  if (shots) await page.screenshot({ path: `${shots}/${story}-0.png` })
  const lost = () =>
    page.evaluate(() => document.querySelector('[class*=_fatal_]') !== null)

  const furthest = first.page - SIZE.height
  const atPads = await page.evaluate(() => {
    const pad = [
      ...document.querySelectorAll('[class*=_docs_] [role=slider]'),
    ].find(e => e.tagName === 'DIV')
    const picture = document.querySelector('[class*=_tv_]')
    return pad === undefined
      ? 0
      : pad.getBoundingClientRect().top - picture.offsetHeight - 40
  })
  // From the top of the page, and with the first pad right under the picture.
  const places = [0, Math.max(0, Math.min(Math.round(atPads), furthest - 90))]
  let scrolled = 0
  let tried = 0
  let knocked = 0
  const under = (x, y) =>
    page.evaluate(
      (px, py) => {
        const el = document.elementFromPoint(px, py)
        const named = el?.closest('[aria-label], button, a')
        const name = named?.getAttribute('aria-label') ?? named?.textContent
        return `${el?.closest('[data-grip]') ? 'the puck of ' : ''}${name ?? el?.className ?? 'nothing'}`
      },
      x,
      y,
    )
  const stuck = []
  const texts = async () => JSON.stringify((await pads()).map(p => p.text))
  for (const from of places)
    for (const y of [0.26, 0.41, 0.56, 0.71, 0.9])
      for (const x of [0.23, 0.74]) {
        await scrollTo(from)
        const was = await texts()
        const on = await under(x * width, y * height)
        await drag(x * width, y * height, 4, -90)
        tried++
        if ((await scrollY()) > from + 15) scrolled++
        else stuck.push(on)
        if ((await texts()) !== was) knocked++
      }

  const failed = []
  const count = (await pads()).length
  for (let n = 0; n < count; n++) {
    await page.evaluate(k => {
      const el = [
        ...document.querySelectorAll('[class*=_docs_] [role=slider]'),
      ].filter(e => e.tagName === 'DIV')[k]
      const r = el.getBoundingClientRect()
      window.scrollBy(0, r.bottom - window.innerHeight + 60)
    }, n)
    await sleep(80)
    const ways = {
      'up after a rest': p =>
        drag(p.x + p.w * 0.2, p.y + p.h * 0.8, 6, -p.h * 0.5, { rest: 220 }),
      'sideways at once': p =>
        drag(p.x + p.w * 0.2, p.y + p.h * 0.3, p.w * 0.6, 4),
      'up from the puck': p =>
        drag(p.grip.x, p.grip.y, 5, p.grip.y > p.y + p.h / 2 ? -60 : 60),
    }
    for (const [way, act] of Object.entries(ways)) {
      const before = (await pads())[n]
      const at = await scrollY()
      await act(before)
      await sleep(180)
      const after = (await pads())[n]
      if (after.text === before.text)
        failed.push(`${before.name} stays put: ${way}`)
      else if ((await scrollY()) !== at)
        failed.push(`${before.name} scrolls the page: ${way}`)
    }
  }
  await sleep(300)
  const button = await page.evaluate(() => {
    const el = document.querySelector('[data-throw]')
    if (el === null) return null
    window.scrollTo(0, 0)
    window.scrollBy(0, el.getBoundingClientRect().bottom - window.innerHeight)
    const r = el.getBoundingClientRect()
    return { x: r.left + 12, y: r.top + r.height / 2 }
  })
  if (button !== null) {
    const lit = () =>
      page.evaluate(() =>
        document.querySelector('[data-throw]').className.includes('thrown'),
      )
    const { x, y } = button
    await sleep(100)
    const at = await scrollY()
    const pressed = await under(x, y)
    await touch('touchStart', x, y)
    await sleep(220)
    for (const dy of [20, 40, 60]) await touch('touchMove', x, y - dy)
    await sleep(60)
    if (!(await lit()))
      failed.push(`a held button let go as the finger drifted (on ${pressed})`)
    if ((await scrollY()) !== at) failed.push('a held button scrolled the page')
    await touch('touchEnd')
    await sleep(300)
    if (at + 40 < furthest) {
      await drag(x, y, 4, -90)
      if ((await scrollY()) <= at + 15)
        failed.push('a swipe over a hold button did not scroll')
      if (await lit()) failed.push('a swipe left a button held in')
    }
  }
  if (shots) {
    await scrollTo(places[1])
    await page.screenshot({ path: `${shots}/${story}-1.png` })
    await scrollTo(9999)
    await page.screenshot({ path: `${shots}/${story}-2.png` })
  }
  if (await lost()) failed.push('the GPU device was lost, so run it again')
  console.log(
    `${story}: picture at ${first.picture}, ${seen.length} of ${count} pads in view on opening, ` +
      `${scrolled}/${tried} swipes scroll${stuck.length ? ` (not from ${stuck.join(', ')})` : ''}, ` +
      `${knocked} move a pad, ` +
      `page ${first.page} tall ${first.wide} wide, ` +
      (failed.length ? `FAILED ${failed.join('; ')}` : 'every drag plays'),
  )
  bad += failed.length
  await page.close()
}
await browser.close()
process.exit(bad ? 1 : 0)
