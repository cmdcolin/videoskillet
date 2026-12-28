// The guide's pages, in the order someone new wants them. This is the header nav
// across the top of every one.
//
// The rest of `docs/` is written for whoever changes the code, so it is read on
// GitHub. Every link to it rewrites to the repo, and `MOVED` sends the addresses
// those files once had here to the same place.
export const GUIDE = [
  { file: 'docs/GETTING-STARTED.md', slug: '', nav: 'Getting started' },
  { file: 'docs/FAQ.md', slug: 'faq', nav: 'FAQ' },
  { file: 'docs/MIDI.md', slug: 'midi', nav: 'MIDI' },
  { file: 'docs/CLI.md', slug: 'cli', nav: 'Command line' },
  { file: 'docs/AI-USAGE.md', slug: 'ai', nav: 'AI agents' },
  { file: 'docs/ENGINE.md', slug: 'engine', nav: 'Build on the engine' },
  { file: 'docs/COMPARISON.md', slug: 'comparison', nav: 'Comparison' },
].map(page => ({
  ...page,
  id: page.file.replace(/^docs\//, '').replace(/\.md$/, ''),
}))

// The address a page is read at. Every link on the site is written in this
// form — site-absolute, ending in a slash — so the depth a page sits at is
// nobody's business but this function's, and the URL a reader copies out of the
// bar carries no filename.
export const href = slug => (slug === '' ? '/guide/' : `/guide/${slug}/`)

// GitHub's anchor ids, so the in-page links the markdown already carries work
// here too.
export const slug = text =>
  text
    .toLowerCase()
    .replaceAll(/[^\da-z -]/g, '')
    .trim()
    .replaceAll(' ', '-')

// Where a markdown link goes on the site, keyed by the source path it resolves
// to. Anything else relative is a file with no page here, so it goes to the repo.
export const LINKS = new Map(GUIDE.map(page => [page.file, href(page.slug)]))

export const REPO = 'https://github.com/cmdcolin/videoskillet/blob/main/'

const ADRS = [
  '0001-hang-rebuilds-not-ends',
  '0002-webgpu-sessions-are-scarce',
  '0003-delete-the-worker-engine',
  '0004-never-destroy-a-presenting-device',
  '0005-saved-profiles-need-an-account',
  '0006-a-take-is-a-seed-and-its-picks',
  '0007-the-fir-passes-are-not-alu-bound',
  '0008-record-h264-high-and-mind-the-chroma',
  '0009-the-receiver-finds-its-own-black',
  '0010-the-account-holds-the-session',
  '0011-app-check-attests-the-client',
  '0012-the-account-keeps-recent-sessions',
  '0013-a-live-take-runs-on-the-wall-clock',
  '0014-the-screen-is-light-in-srgb-bytes',
  '0015-the-flywheel-compares-phase',
  '0016-no-rutt-etra-scan-processor',
  '0017-the-picture-follows-what-the-room-hears',
]

// Addresses the guide published before it was cut down to the pages above.
// `llms-full.txt` holds the control table that `/guide/effects/` printed.
export const MOVED = {
  '/guide/features': '/guide/',
  '/guide/effects': '/llms-full.txt',
  '/guide/optimizations': `${REPO}docs/OPTIMIZATIONS.md`,
  '/guide/development': `${REPO}docs/DEVELOPMENT.md`,
  '/guide/editor': `${REPO}docs/EDITOR.md`,
  '/guide/ideas': `${REPO}docs/IDEAS.md`,
  '/guide/curation': `${REPO}docs/CURATION.md`,
  '/guide/decisions': `${REPO}docs/adr/README.md`,
  ...Object.fromEntries(
    ADRS.map(name => [`/guide/adr-${name}`, `${REPO}docs/adr/${name}.md`]),
  ),
}
