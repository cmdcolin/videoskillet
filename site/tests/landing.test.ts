import { experimental_AstroContainer } from 'astro/container'
import { beforeAll, expect, test } from 'vitest'

import { CLIPS, demos, gallery, showcase } from '../../scripts/demos.mjs'
import { PAGES } from '../../src/lab/singles'
import { SITE } from '../lib/site'
import GalleryPage from '../pages/gallery.astro'
import Landing from '../pages/index.astro'

import { readFileSync } from 'node:fs'

let landing = ''
let page = ''

const render = async (
  component: Parameters<experimental_AstroContainer['renderToString']>[0],
) => {
  const container = await experimental_AstroContainer.create()
  return (await container.renderToString(component)).replace(
    /\sdata-astro-source-(?:file|loc)="[^"]*"/g,
    '',
  )
}

beforeAll(async () => {
  landing = await render(Landing)
  page = await render(GalleryPage)
})

const bytes = (path: string) =>
  readFileSync(`public/${path.replace(/^\//, '')}`).length

test('the headline is the title card, and it says the headline', () => {
  const img = /<img[^>]+src="(\/hero-title\.webp)"[^>]*>/.exec(landing)
  expect(img?.[1]).toBe('/hero-title.webp')
  expect(img?.[0]).toContain('alt="WebGPU analog video emulation."')
  expect(landing).toContain('srcset="/hero-title-narrow.webp"')
  expect(bytes('/hero-title.webp')).toBeGreaterThan(0)
  expect(bytes('/hero-title-narrow.webp')).toBeGreaterThan(0)
})

test('the headline opens in the app on its own plate', () => {
  const href = /<a href="(\/app\/\?iurl=[^"]+)"/.exec(landing)?.[1]
  const query = new URL(
    href!.replaceAll('&#38;', '&').replaceAll('&amp;', '&'),
    'https://videoskillet.com',
  ).searchParams
  expect(bytes(query.get('iurl')!)).toBeGreaterThan(0)
  expect(query.get('preset')).toBe('vhs')
})

test('each hero button names a tool and says what it is', () => {
  const tools = [
    ...landing.matchAll(
      /<a class="btn" href="([^"]+)"[^>]*>\s*([^<]+?) →\s*<\/a>\s*<span class="toolSays"[^>]*>([^<]+)/g,
    ),
  ].map(([, href, name, says]) => [href, name, says])
  expect(tools).toEqual([
    ['/app/', 'Launch the emulator', 'Load a video, pick a preset'],
    ['/lab/', 'Interactive demos', `${PAGES.length} effects, one at a time`],
    ['/cam/', 'Use your camera', 'Live, on a phone or webcam'],
  ])
})

test('the home page shows six presets and links the rest', () => {
  expect(landing.match(/class="demo"/g)).toHaveLength(6)
  expect(landing).toContain(`<a href="/gallery/">All ${gallery.length} in`)
  expect(page.match(/class="demo"/g)).toHaveLength(gallery.length)
})

// The bar hides its links on a phone, which leaves the footer to carry them.
test('the footer reaches every page the bar does', () => {
  const footer: string[] = SITE.footer.map(([href]) => href)
  for (const [href] of SITE.nav) expect(footer).toContain(href)
  expect(footer).toContain('/cam/')
})

test('the head script is in both pages as they arrive', () => {
  for (const html of [landing, page]) {
    const head = html.indexOf("root.classList.add('phone')")
    expect(head).toBeGreaterThan(-1)
    expect(head).toBeLessThan(html.indexOf('<body'))
  }
})

test('there are demos, and one of them can be a slide', () => {
  expect(demos.length).toBeGreaterThan(3)
  expect(showcase.length).toBeGreaterThan(0)
  expect(gallery.length).toBeGreaterThan(0)
})

// The clip is on the bucket, so what can be checked here is that the card points
// there, and the still ships with the page so it has to be on disk.
test.each(demos)('$name has a recording and a still', demo => {
  expect(demo.clip).toBe(`${CLIPS}${demo.file}.mp4`)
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
