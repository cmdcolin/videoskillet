import { PICTURES, pictureFile } from '../src/lab/pictures.ts'
import { PORTRAIT_CREDIT, PORTRAIT_FILE } from '../src/lab/portrait.ts'
import {
  CLIPS,
  NEBULA_CREDIT,
  NEBULA_FILE,
} from '../src/lab/stories/chromakeyClips.ts'

import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const commons = name => `https://commons.wikimedia.org/wiki/File:${name}`

const REHOSTED = {
  'artifacts-fashion-film.webm': [
    commons('ARTIFACTS_-_Fashion_Film.webm'),
    'transcoded',
  ],
  'artifacts-fashion-film-orb.webm': [
    commons('ARTIFACTS_-_Fashion_Film.webm'),
    'trimmed, slowed down and transcoded',
  ],
  'fashion-film-phone-box.webm': [
    commons('Debora_Fantini_(Fashion_Film).webm'),
    'trimmed and transcoded',
  ],
  'figure-skater-spin-alpha.webm': [
    commons('Nina_Pinzarrone_2025_Worlds_Short_Program_spins.webm'),
    'trimmed, background removed, enlarged, looped',
  ],
  'forest-red-top.webm': [
    commons('Mila_Azul_-_Forest_and_Lido.webm'),
    'trimmed and transcoded',
  ],
  'jellyfish-genoa.webm': [
    commons('Jellyfish_at_the_Aquarium_of_Genoa.ogv'),
    'trimmed and transcoded',
  ],
  'paris-carousel.webm': [
    commons('Gloria_Sol_in_Paris_by_night.webm'),
    'trimmed and transcoded',
  ],
  'paris-night-portrait.webm': [
    commons('Gloria_Sol_in_Paris_by_night.webm'),
    'trimmed and transcoded',
  ],
  'ribbon-gymnast-alpha.webm': [
    commons('Varvara_FILIOU_(GRE)_ribbon_-_2016_Thiais_trainings.webm'),
    'trimmed, background removed, looped',
  ],
  'swift-alpha.webm': [
    {
      title: 'Swift Spacecraft Animations: 2025',
      author: "NASA's Scientific Visualization Studio",
      license: 'Public domain',
      url: 'https://svs.gsfc.nasa.gov/14786',
    },
    'trimmed and transcoded',
  ],
  'black.png': null,
}

const fileName = url => {
  const path = decodeURIComponent(decodeURIComponent(url).split('?')[0])
  const wiki = path.split('/wiki/File:')[1]
  const parts = path.split('/commons/')[1]?.split('/') ?? []
  const upload = parts[['thumb', 'transcoded'].includes(parts[0]) ? 3 : 2]
  return (wiki ?? upload)?.replaceAll('_', ' ')
}

const balanced = url =>
  url.endsWith(')') && url.split(')').length > url.split('(').length
    ? url.slice(0, -1)
    : url

const demos = JSON.parse(readFileSync('demos.json', 'utf8'))
const flatten = list => list.flatMap(d => [d, ...flatten(d.riffs ?? [])])
const posts = execFileSync('git', ['ls-files', 'site/posts/*.md', 'README.md'])
  .toString()
  .split('\n')
  .filter(f => f !== '' && !f.endsWith('CLAUDE.md'))
const documents = [
  ...flatten(demos).map(d => [`demo “${d.name}”`, d.query]),
  ...posts.map(f => [f, readFileSync(f, 'utf8')]),
]

const works = new Map()
const use = (key, where, change) => {
  const work = works.get(key) ?? { uses: new Set(), changes: new Set() }
  works.set(key, work)
  work.uses.add(where)
  if (change) work.changes.add(change)
}

for (const [where, raw] of documents) {
  const text = raw.replace(/%2F/gi, '/').replace(/%3A/gi, ':')
  for (const [url] of text.matchAll(
    /https:\/\/(?:upload|thumb|commons)\.wikimedia\.org\/[^\s"'&<>\]`]+/g,
  )) {
    const name = fileName(balanced(url.replace(/[.,;]$/, '')))
    if (name) use(name, where)
  }
  for (const [, file] of text.matchAll(/videoskillet\/lab\/([\w-]+)/g)) {
    const clip = CLIPS.find(c => c.file === file)
    if (clip) use(fileName(clip.credit.href), where)
    if (NEBULA_FILE.startsWith(`${file}.`)) use(NEBULA_CREDIT, where)
  }
  if (text.includes(`/lab/${PORTRAIT_FILE}`)) use(PORTRAIT_CREDIT, where)
  // `christus-wide.jpg` is another crop of `christus`.
  for (const [, id] of text.matchAll(/\/lab\/pictures\/(\w+)/g))
    use(fileName(PICTURES[id].credit.url), where)
  for (const [, hosted] of text.matchAll(
    /videoskillet\/sources\/([\w.-]+\.\w+)/g,
  )) {
    if (!(hosted in REHOSTED))
      throw new Error(`${hosted} has no entry in REHOSTED`)
    const entry = REHOSTED[hosted]
    if (entry) {
      const [source, change] = entry
      use(
        typeof source === 'string' ? fileName(source) : source,
        where,
        `${hosted}: ${change}`,
      )
    }
  }
}

use('Station-Master Tama.JPG', 'public/sample.jpg')
use(
  {
    title: 'Lava',
    author: 'Acidrain',
    license: 'CC BY-SA 2.5',
    url: 'https://archive.org/details/gruen011',
  },
  'site/posts/audio-reactive-glitches.md',
  'videoskillet/blog/audio-lightning.mp4 and audio-shared-tab-callout.mp4: cut short, CC BY-SA 4.0',
)
use(
  '1951 Toni Frissell outdoor fashion photo of model and lighthouse (enhanced).jpg',
  'public/lab/ (cropped)',
)
use(
  'Station-Master Tama.JPG',
  'public/camthumbs/ (cropped, and under our effects, CC BY-SA 3.0)',
)
use(
  'Station-Master Tama.JPG',
  'public/presetthumbs/ (cropped, and under our effects, CC BY-SA 3.0)',
)
use('Station-Master Tama.JPG', 'public/demo-v2.mp4 (our effects, CC BY-SA 3.0)')

use(
  'Gummihammer.png',
  'the lab’s rubber mallet',
  'src/lab/photos/mallet.webp: cut out, straightened and resized',
)
use('Orion TV1326C.jpg', 'the lab’s TV set', 'src/lab/tv-plain.webp: cut out')
use(
  'Old TV set (3804053850).jpg',
  'the lab’s TV set',
  'src/lab/tv-walnut.webp: cut out',
)

for (const { file, credit } of CLIPS)
  use(
    fileName(credit.href),
    'the lab’s chroma key',
    `videoskillet/lab/${file}: ${credit.made}, re-encoded`,
  )
use(
  NEBULA_CREDIT,
  'the lab’s chroma key',
  `videoskillet/lab/${NEBULA_FILE}: resized`,
)
use(
  PORTRAIT_CREDIT,
  'the lab’s tape loop',
  `public/lab/${PORTRAIT_FILE}: cropped and resized; public/lab/stills/: under our effects`,
)
for (const [id, { credit }] of Object.entries(PICTURES))
  use(
    fileName(credit.url),
    'the lab’s pictures',
    `public/lab/${pictureFile(id)}: cropped and resized; public/lab/stills/: under our effects`,
  )
use(
  fileName(CLIPS.find(c => c.label === 'ice dance').credit.href),
  'the home page’s lab card and the lab’s tiles',
  'public/lab/stories.webp and public/lab/stills/ (keyed over the nebula, under our effects)',
)

const guide = JSON.parse(readFileSync('src/lab/tvGuide.json', 'utf8'))
for (const show of Object.values(guide.shows)) {
  use(
    {
      title: show.title,
      author: show.creator,
      license: show.licence,
      url: show.url,
    },
    'the lab’s station footage',
    'videoskillet/lab/: cut and re-encoded; public/lab/stills/: under our effects',
  )
}

// The performers of the presets in src/lab/stacks.ts, which node cannot load, and
// the dancer under the magnet.
const TILED = {
  flamenco: 'public/lab/stills/ and public/lab/og.jpg',
  ribbon: 'public/lab/stills/',
  skater: 'public/demos/',
}
for (const { label, credit } of CLIPS)
  if (label in TILED)
    use(
      fileName(credit.href),
      'the lab’s tiles',
      `${TILED[label]}: keyed, under our effects, ${credit.licence}`,
    )

const plain = html =>
  (html ?? '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()

const lookUp = async names => {
  const query = new URLSearchParams({
    action: 'query',
    format: 'json',
    prop: 'imageinfo',
    iiprop: 'extmetadata|url',
    titles: names.map(n => `File:${n}`).join('|'),
  })
  const response = await fetch(
    `https://commons.wikimedia.org/w/api.php?${query}`,
    {
      headers: { 'User-Agent': 'thirdparty-notices/1.0' },
    },
  )
  if (!response.ok) throw new Error(`Commons answered ${response.status}`)
  const { pages, normalized = [] } = (await response.json()).query
  return names.map(name => {
    const asked = `File:${name}`
    const title = normalized.find(n => n.from === asked)?.to ?? asked
    const info = Object.values(pages).find(p => p.title === title)
      ?.imageinfo?.[0]
    const license = plain(info?.extmetadata.LicenseShortName?.value)
    if (!license) throw new Error(`No licence on Commons for ${name}`)
    return [
      name,
      {
        title: name,
        author: plain(info.extmetadata.Artist?.value) || 'Unknown',
        license,
        url: info.descriptionurl,
      },
    ]
  })
}

const names = [...works.keys()].filter(k => typeof k === 'string').sort()
const batches = Array.from({ length: Math.ceil(names.length / 20) }, (_, i) =>
  names.slice(i * 20, i * 20 + 20),
)
const found = new Map((await Promise.all(batches.map(lookUp))).flat())

const cell = text => text.replaceAll('|', '\\|')
const rows = [...works]
  .map(([key, work]) => ({
    ...(typeof key === 'string' ? found.get(key) : key),
    ...work,
  }))
  .sort((a, b) => a.title.localeCompare(b.title, 'en'))
  .map(
    w =>
      `| ${[`[${w.title}](<${w.url}>)`, w.author, w.license, [...w.changes].sort().join('; '), [...w.uses].sort().join(', ')].map(cell).join(' | ')} |`,
  )

writeFileSync(
  'THIRD_PARTY.md',
  `<!-- Generated by scripts/thirdparty.mjs. Run \`pnpm thirdparty\` to rebuild. -->

# Third-party material

The [MIT License](https://github.com/cmdcolin/videoskillet/blob/main/LICENSE) covers the code. The photos, footage and scans listed
here keep their own licences. Stills and clips that we rendered from them are
adaptations, and those made from a share-alike (BY-SA) work are under the same
licence as that work.

## Footage and photos

| Work | Author | Licence | Changes to our hosted copy | Used in |
| --- | --- | --- | --- | --- |
${rows.join('\n')}
`,
)
console.log(`THIRD_PARTY.md: ${rows.length} works`)
