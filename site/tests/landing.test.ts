import { experimental_AstroContainer } from 'astro/container'
import { beforeAll, expect, test } from 'vitest'

import {
  CLIPS as DEMO_CLIPS,
  demos,
  gallery,
  showcase,
} from '../../scripts/demos.mjs'
import { beatSecs, CLIPS, NARROW, slides } from '../../scripts/reel.mjs'
import { SITE } from '../lib/site'
import Landing from '../pages/index.astro'

import { readFileSync } from 'node:fs'

// The page rendered, rather than a file read off disk. It used to be the second
// — `demogen.mjs` wrote the stage, the cards and the hero into `index.html` and
// these tests string-sliced them back out, because a generated block in a
// checked-in file is a thing a person can also edit. The page maps over the
// same two lists itself now, so what is worth checking is what generation
// cannot settle: that a slide has recordings behind it at all, that the stage
// advances on each slide's own length, and that exactly one still is fetched
// eagerly.
let page = ''
let stage = ''

beforeAll(async () => {
  const container = await experimental_AstroContainer.create()
  page = (await container.renderToString(Landing)).replace(
    /\sdata-astro-source-(?:file|loc)="[^"]*"/g,
    '',
  )
  stage = page.slice(
    page.indexOf('<div class="stage">'),
    page.indexOf('<div class="slideBar">'),
  )
})

const bytes = (path: string) =>
  readFileSync(`public/${path.replace(/^\//, '')}`).length

test('the headline is the title card, and it says the headline', () => {
  const img = /<img[^>]+src="(\/hero-title\.webp)"[^>]*>/.exec(page)
  expect(img?.[1]).toBe('/hero-title.webp')
  expect(img?.[0]).toContain('alt="WebGPU analog video emulation."')
  expect(page).toContain('srcset="/hero-title-narrow.webp"')
  expect(bytes('/hero-title.webp')).toBeGreaterThan(0)
  expect(bytes('/hero-title-narrow.webp')).toBeGreaterThan(0)
})

test('every hero button says what it opens', () => {
  const hero = page.slice(
    page.indexOf('class="heroCta"'),
    page.indexOf('class="req gpuwarn"'),
  )
  const links = [
    ...hero.matchAll(/<a class="([^"]+)" href="([^"]+)"[^>]*>(.*?)<\/a>/gs),
  ].map(([, kind = '', href, inner = '']) => ({
    kind: kind.split(' '),
    says: `${href} ${inner
      .replaceAll(/<[^>]+>|→/g, '')
      .replaceAll(/\s+/g, ' ')
      .trim()}`,
  }))
  const shownWithout = (hidden: string) =>
    links.filter(l => !l.kind.includes(hidden)).map(l => l.says)
  expect(shownWithout('onPhone')).toEqual([
    '/app/ Open the app',
    '/lab/ Open the lab',
    '/cam/ Open the camera',
  ])
  expect(shownWithout('offPhone')).toEqual([
    '/cam/ Open the camera',
    '/app/ Open the app',
    '/lab/ Open the lab',
  ])
})

// The bar hides its links on a phone, which leaves the footer to carry them.
test('the footer reaches every page the bar does', () => {
  const footer: string[] = SITE.footer.map(([href]) => href)
  for (const [href] of SITE.nav) expect(footer).toContain(href)
  expect(footer).toContain('/cam/')
})

// The stylesheet is read off disk rather than out of the render: vitest resolves
// `?raw` on a `.css` file to an empty string — vite's CSS pipeline takes it
// before the `raw` query is honoured — while the same import on the `.js` gives
// its source. The build inlines both (`dist/index.html` carries the rule), so
// what is checked here is the rule, and that the page still inlines a
// stylesheet at all.
const stylesheet = readFileSync('site/styles/landing.css', 'utf8')

test('the stage starts still, and every reader gets the way in', () => {
  expect(page).toContain("veil.className = 'stageVeil'")
  expect(page).toContain('<style')
  expect(page).toContain(
    'const running = () => inView && !document.hidden && asked',
  )
  expect(/\.stageVeil \{\s*position: absolute;/.test(stylesheet)).toBe(true)
  expect(page).toContain('class="slideTabs"')
})

test('the tabs and the head script are in the page as it arrives', () => {
  const tabs = [...page.matchAll(/class="chip slideTab"[^>]*>\s*([^<]+?)\s*</g)]
  expect(tabs.map(tab => tab[1])).toEqual(slides.map(slide => slide.name))
  const head = page.indexOf("root.classList.add('phone')")
  expect(head).toBeGreaterThan(-1)
  expect(head).toBeLessThan(page.indexOf('<body'))
})

test('the carousel has slides', () => {
  expect(slides.length).toBeGreaterThan(0)
})

// The clips are on the bucket, so what can be checked here is that a slide
// points there; the stills ship with the page and have to be on disk.
test.each(slides)(
  '$name has both stills, and its clips on the bucket',
  slide => {
    expect(slide.clip).toBe(`${CLIPS}${slide.file}.mp4`)
    expect(slide.narrowClip).toBe(`${CLIPS}${slide.file}-narrow.mp4`)
    expect(bytes(slide.still)).toBeGreaterThan(0)
    expect(bytes(slide.narrowStill)).toBeGreaterThan(0)
  },
)

test.each(slides)('$name reaches the stage', slide => {
  expect(stage).toContain(`data-src="${slide.clip}"`)
  expect(stage).toContain(`data-src-narrow="${slide.narrowClip}"`)
  expect(stage).toContain(`data-name="${slide.name}"`)
  expect(stage).toContain(slide.alt.slice(0, 60))
})

const total = (act: { secs?: number }[]) =>
  act.reduce((sum, beat) => sum + Number(beatSecs(beat)), 0)

test.each(slides)('$name is held for its own length', slide => {
  const at = (attr: string) =>
    new RegExp(`data-name="${slide.name}"[^>]*${attr}="([\\d.]+)"`, 's').exec(
      stage,
    )?.[1]
  expect(Number(at('data-secs'))).toBeCloseTo(total(slide.act), 1)
  expect(Number(at('data-secs-narrow'))).toBeCloseTo(total(slide.narrowAct), 1)
})

test('one still is fetched, and the rest wait for their slide', () => {
  expect([...stage.matchAll(/<img[^>]+\ssrc="/g)]).toHaveLength(1)
  expect([...stage.matchAll(/<img[^>]+data-src="/g)]).toHaveLength(
    slides.length - 1,
  )
})

test('the narrow breakpoint is written down once, where the page reads it', () => {
  expect(/<source\s+media="([^"]+)"/.exec(stage)?.[1]).toBe(NARROW.at)
  expect(stage).toContain(`srcset="${slides[0]!.narrowPoster}"`)
})

test('the stage opens on the first slide, and every slide is in it once', () => {
  expect(/class="slide on"\s+data-name="([^"]+)"/.exec(stage)?.[1]).toBe(
    slides[0]!.name,
  )
  expect([...stage.matchAll(/class="slide[^"]*"\s+data-name=/g)]).toHaveLength(
    slides.length,
  )
})

test('there are demos, and one of them can be a slide', () => {
  expect(demos.length).toBeGreaterThan(3)
  expect(showcase.length).toBeGreaterThan(0)
  expect(gallery.length).toBeGreaterThan(0)
})

// Same split as the carousel's above: the clip is on the bucket, so what can be
// checked here is that the card points there, and the still ships with the page
// so it has to be on disk.
test.each(demos)('$name has a recording and a still', demo => {
  expect(demo.clip).toBe(`${DEMO_CLIPS}${demo.file}.mp4`)
  expect(bytes(demo.still)).toBeGreaterThan(0)
})

test.each(gallery)('$name is a card on the page', demo => {
  expect(page).toContain(demo.href.replaceAll('&', '&amp;'))
  expect(page).toContain(`data-src="${demo.clip}"`)
})

// `says` isn't shown on the page, but every demo still carries one as a record
// of which mechanism it is.
test.each(demos)('$name says which mechanism it is', demo => {
  expect(demo.says.length).toBeGreaterThan(20)
  expect(demo.says.endsWith('.')).toBe(true)
})

const posts = gallery.flatMap(demo => demo.posts)

test('there is at least one post link to check the concept against', () => {
  expect(posts.length).toBeGreaterThan(0)
})

test.each(posts)('$title is a link under its demo’s card', post => {
  expect(page).toContain(
    `href="${post.href}" title="${post.title.replaceAll("'", '&#39;')}">${post.label}</a>`,
  )
})

test.each(gallery.filter(demo => demo.posts.length > 0))(
  '$name labels its posts blog, or blog1, blog2 when there are several',
  demo => {
    expect(demo.posts.map(post => post.label)).toEqual(
      demo.posts.length === 1
        ? ['blog']
        : demo.posts.map((_, i) => `blog${i + 1}`),
    )
  },
)

const riffs = gallery.flatMap(demo => demo.riffs)

test.each(riffs)('$name is a link under its demo’s card', riff => {
  expect(page).toContain(
    `href="${riff.href.replaceAll('&', '&amp;')}" data-cam="${riff.cam.replaceAll('&', '&amp;')}">${riff.name}</a>`,
  )
})

// A phone's script swaps each gallery link for this one, so it has to be on the
// card and open the same board on the camera page.
test.each(gallery)('$name has a camera link on its card', demo => {
  expect(page).toContain(`data-cam="${demo.cam.replaceAll('&', '&amp;')}"`)
  expect(demo.cam).toBe(
    `/cam/#${demo.query.slice(1)}&name=${encodeURIComponent(demo.name)}`,
  )
})
