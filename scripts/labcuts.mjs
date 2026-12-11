// Cuts the lab's channel clicker shows out of public-domain TV on the Internet
// Archive, and writes src/lab/tvGuide.json, which the clicker and the credits
// read.
//
// Usage: node scripts/labcuts.mjs <outDir> [--upload]
//
// Each show is read straight from its original upload over HTTP, so ffmpeg
// fetches only the seconds it cuts. A show of WHOLE_S or less goes in whole,
// and a longer one gives a cut at each of PLACES, clear of its titles and
// credits. Every cut is encoded twice: AV1 for the browsers that decode it, and
// H.264 for the ones that do not, such as a Mac without AV1 hardware.
// `--download` fetches each original with curl first, for an ffmpeg build that
// cannot read from the network.
// `--upload` syncs the folder to the bucket's videoskillet/lab/ prefix.

import { publishFolder } from './bucket.mjs'

import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

const CHANNELS = [
  {
    number: 2,
    shows: [
      'popeye_patriotic_popeye',
      'popeye_shuteye_popeye',
      'popeye_taxi-turvey',
      'woody_woodpecker_pantry_panic',
      'mighty_mouse_wolf_wolf',
      'felix_the_cat_the_goos_that_laid_the_golden_egg',
    ],
  },
  {
    number: 3,
    shows: [
      'superman_the_mechanical_monsters',
      'felix_the_cat_the_goos_that_laid_the_golden_egg',
      'mighty_mouse_wolf_wolf',
    ],
  },
  {
    number: 4,
    shows: [
      'Coke_Commercial',
      'ShastaSodaCommercial-Frankenstein',
      'Sugar_Crisps_Ad1',
      'DuMont_Set_Commercial',
      'UNIVAC-AD-2',
      'DeSoto5',
    ],
  },
  {
    number: 5,
    shows: ['DuckandC1951', 'GoodTabl1951', 'MindYour1953'],
  },
  {
    number: 6,
    shows: [
      'Coke_Commercial',
      'ShastaSodaCommercial-Frankenstein',
      'Sugar_Crisps_Ad1',
      'DuMont_Set_Commercial',
      'UNIVAC-AD-2',
      'DeSoto5',
    ],
  },
  {
    number: 7,
    shows: [
      'superman_electric_earthquake',
      'superman_eleventh_hour',
      'superman_the_mechanical_monsters',
    ],
  },
  {
    number: 9,
    shows: ['bb_snow_white', 'bb_minnie_the_moocher', 'bb_and_grampy'],
  },
  {
    number: 11,
    shows: ['WhattoDo1950', 'DateWith1950', 'Beginnin1953'],
  },
  {
    number: 13,
    shows: ['reefer_madness1938', 'NightOfTheLivingDead1968-Restored'],
  },
  {
    number: 14,
    shows: ['house_on_haunted_hill_ipod', 'TheLittleShopOfHorrors1960'],
  },
  {
    number: 15,
    shows: ['his_girl_friday', 'Kansas_City_Confidential_1952'],
  },
  {
    number: 16,
    shows: ['CarnivalofSouls', 'TheKillerShrews'],
  },
]

const CUT_S = 600
const WHOLE_S = 630
const PLACES = [0.3, 0.65]
const HOSTED = 'https://myloveydove.com/videoskillet/lab/'
const VIDEO_FORMATS = new Set([
  'MPEG2',
  'MPEG1',
  'MPEG4',
  'h.264',
  'h.264 IA',
  'Ogg Video',
  'Windows Media',
  '512Kb MPEG4',
])

const [outDir, ...flags] = process.argv.slice(2)
if (outDir === undefined) {
  console.error(
    'usage: node scripts/labcuts.mjs <outDir> [--download] [--upload]',
  )
  process.exit(1)
}
const upload = flags.includes('--upload')
const download = flags.includes('--download')
mkdirSync(outDir, { recursive: true })

const TRIES = 4

const retried = async (what, attempt) => {
  for (let i = 1; ; i++) {
    try {
      return await attempt()
    } catch (e) {
      if (i === TRIES) throw e
      console.warn(`${what} failed (${e.message}), try ${i + 1} of ${TRIES}`)
      await new Promise(r => setTimeout(r, 3000 * i))
    }
  }
}

const meta = id =>
  retried(`metadata for ${id}`, async () => {
    const r = await fetch(`https://archive.org/metadata/${id}`)
    if (!r.ok) throw new Error(`archive.org ${r.status} for ${id}`)
    return r.json()
  })

const seconds = raw =>
  String(raw)
    .split(':')
    .reduce((total, part) => total * 60 + Number(part), 0)

const original = (id, files) => {
  const videos = files.filter(
    f => VIDEO_FORMATS.has(f.format) && Number(f.height ?? 0) <= 576,
  )
  const best = videos.toSorted(
    (a, b) =>
      Number(b.height ?? 0) - Number(a.height ?? 0) ||
      Number(a.size ?? 0) - Number(b.size ?? 0),
  )[0]
  if (best === undefined) throw new Error(`no video file in ${id}`)
  return best
}

const licence = url =>
  /publicdomain/.test(url ?? '')
    ? 'Public domain'
    : 'Not stated by the Internet Archive'

const slug = id => id.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')

const encode = (source, start, length, base) => {
  const pictures =
    'bwdif=mode=send_frame:deint=interlaced,scale=iw*sar:ih,scale=-2:480,setsar=1,split=2[av1][avc]'
  const sound = ['-map', '0:a:0?', '-af', 'loudnorm=I=-18:TP=-2', '-ac', '1']
  const audio = ['-c:a', 'aac', '-b:a', '48k', '-movflags', '+faststart']
  execFileSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-ss',
      String(start),
      '-t',
      String(length),
      '-i',
      source,
      '-filter_complex',
      `[0:v]${pictures}`,
      '-map',
      '[av1]',
      ...sound,
      '-c:v',
      'libaom-av1',
      '-cpu-used',
      '6',
      '-row-mt',
      '1',
      '-tiles',
      '2x2',
      '-crf',
      '48',
      '-b:v',
      '0',
      '-g',
      '120',
      '-pix_fmt',
      'yuv420p',
      ...audio,
      `${base}.tmp.av1.mp4`,
      '-map',
      '[avc]',
      ...sound,
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '30',
      '-g',
      '60',
      '-pix_fmt',
      'yuv420p',
      ...audio,
      `${base}.tmp.h264.mp4`,
    ],
    { stdio: 'inherit' },
  )
  renameSync(`${base}.tmp.av1.mp4`, `${base}.av1.mp4`)
  renameSync(`${base}.tmp.h264.mp4`, `${base}.h264.mp4`)
}

const shows = {}
const channels = []
for (const channel of CHANNELS) {
  const cuts = []
  for (const id of channel.shows) {
    const m = await meta(id)
    const file = original(id, m.files)
    const remote = `https://archive.org/download/${id}/${encodeURIComponent(file.name)}`
    const fetched = join(outDir, `source-${slug(id)}`)
    const length =
      file.length === undefined
        ? Number(
            execFileSync('ffprobe', [
              '-v',
              'error',
              '-show_entries',
              'format=duration',
              '-of',
              'csv=p=0',
              remote,
            ]),
          )
        : seconds(file.length)
    const starts =
      length <= WHOLE_S ? [0.5] : PLACES.map(p => Math.round(length * p))
    shows[id] = {
      title: String(m.metadata.title),
      creator: String(m.metadata.creator ?? 'Unknown'),
      licence: licence(m.metadata.licenseurl),
      url: `https://archive.org/details/${id}`,
    }
    for (const [k, start] of starts.entries()) {
      const name = `${slug(id)}-${k + 1}`
      const base = join(outDir, name)
      const cut = length <= WHOLE_S ? Math.max(1, length - 1) : CUT_S
      if (!existsSync(`${base}.h264.mp4`)) {
        console.log(`${name}: ${file.name} from ${start}s for ${cut}s`)
        await retried(name, async () => {
          if (download && !existsSync(fetched))
            execFileSync('curl', ['-fsSL', '-o', fetched, remote])
          encode(download ? fetched : remote, start, cut, base)
        })
      }
      cuts.push({ show: id, base: `${HOSTED}${name}` })
    }
    rmSync(fetched, { force: true })
  }
  channels.push({ number: channel.number, cuts })
}

if (upload) publishFolder(outDir, 's3://myloveydove.com/videoskillet/lab/')

writeFileSync(
  'src/lab/tvGuide.json',
  `${JSON.stringify({ channels, shows }, null, 2)}\n`,
)
console.log(
  `${channels.reduce((n, c) => n + c.cuts.length, 0)} cuts → src/lab/tvGuide.json`,
)
