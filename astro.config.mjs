import { rehypeShiki, unified } from '@astrojs/markdown-remark'
import react from '@astrojs/react'
import { defineConfig } from 'astro/config'
import rehypeRaw from 'rehype-raw'

import { stampDist } from './scripts/swstamp.mjs'
import { MOVED } from './site/lib/pages.mjs'
import { rehypeGuide } from './site/lib/rehype-guide.mjs'
import { remarkGuide } from './site/lib/remark-guide.mjs'
import { appDefine, appPlugins, reactCompiler } from './vite.shared.ts'

import { copyFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const FIGURES = 'docs/img'

const TYPES = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
}

// Blog posts get coloured code. The guide keeps its plain <pre>.
const rehypePostCode = () => {
  const highlight = rehypeShiki({ theme: 'github-dark' })
  return (tree, file) =>
    file.path?.includes('/site/posts/') ? highlight(tree, file) : undefined
}

// The figures stay at `/guide/img/<name>`, copied flat rather than handed to
// Astro's asset pipeline. `shots.json` joins a figure to the app session that
// produced it on the bare filename.
const figures = () => ({
  name: 'guide-figures',
  hooks: {
    'astro:server:setup': ({ server }) => {
      // Vite strips the base before middlewares run, so the path arrives here
      // as `/img/…` rather than `/guide/img/…`.
      server.middlewares.use((req, res, next) => {
        const path = decodeURIComponent(
          new URL(req.url, 'http://guide').pathname,
        )
        const name = /^(?:\/guide)?\/img\/(.+)$/.exec(path)
        const file = name === null ? undefined : join(FIGURES, name[1])
        const type = file === undefined ? undefined : TYPES[extname(file)]
        if (type === undefined || !file.startsWith(`${FIGURES}/`)) {
          next()
        } else {
          res.writeHead(200, {
            'content-type': type,
            'cache-control': 'no-store',
          })
          res.end(readFileSync(file))
        }
      })
    },
    'astro:build:done': ({ dir }) => {
      const out = join(fileURLToPath(dir), 'guide', 'img')
      mkdirSync(out, { recursive: true })
      for (const file of readdirSync(FIGURES)) {
        copyFileSync(join(FIGURES, file), join(out, file))
      }
    },
  },
})

// public/sw.js names its cache after the build, so the copy in dist gets the
// build's id once every asset has been written.
const serviceWorker = () => ({
  name: 'sw-stamp',
  hooks: {
    'astro:build:done': ({ dir, logger }) => {
      logger.info(`sw.js stamped with build ${stampDist(fileURLToPath(dir))}`)
    },
  },
})

export default defineConfig({
  site: 'https://videoskillet.com',
  srcDir: './site',
  // Astro owns the site root, so it builds first and vite adds the three app
  // entries to what it left (vite.config.ts).
  outDir: './dist',
  publicDir: './public',
  // A page is a directory with an index inside it, so it is read at
  // `/guide/faq/` and every link the site writes ends in a slash. `preserve`
  // emitted `faq.html` and put that filename in the address bar. The slugs stay
  // flat, so every page is one level deep and the figures are at `/guide/img/`
  // from all of them.
  // `assets` rather than `_astro`: `scripts/render/compile.mjs` bundles
  // `dist/assets` into the `serve` binary.
  build: { format: 'directory', assets: 'assets' },
  // Astro's HTML minifier strips whitespace-only text nodes between elements,
  // so `Built by\n<a>cmdcolin</a>.` renders as "Built bycmdcolin." and the
  // markup needs `{' '}` spacers to read as a sentence. Off, the browser
  // collapses the newline to the one space that was written; the bytes it
  // costs are nothing against a handful of static pages.
  compressHTML: false,
  redirects: {
    ...MOVED,
    '/blog/agent-drives-the-app': '/blog/ai-agents-and-developers/',
    '/blog/lab': '/blog/ai-agents-and-developers/',
    '/blog/alpha-keying': '/blog/keyer-ghosts/#transparent-pictures',
    '/blog/descrambler-loses-its-key':
      '/blog/better-scramble-channel/#the-box-on-a-weak-signal',
    '/blog/oak-sigma-and-videocipher':
      '/blog/better-scramble-channel/#videocipher-ii',
    '/blog/preset-tiles': '/blog/',
    '/blog/music-moves-the-picture': '/blog/audio-reactive-glitches/',
  },
  integrations: [
    figures(),
    serviceWorker(),
    react({ compiler: reactCompiler }),
  ],
  server: { port: 5199 },
  vite: {
    plugins: appPlugins(),
    define: appDefine,
    // `hidden` writes the maps without a `sourceMappingURL` comment, so no
    // browser asks for them. CI keeps them out of the published site and
    // stores them as an artifact; scripts/symbolicate.mjs reads them.
    build: { sourcemap: 'hidden' },
    // The person cutout's worker imports the segmenter's runtime as a module,
    // which only a module worker can do.
    worker: { format: 'es' },
    server: {
      // forwardConsole relays console.* through the dev server, which reports
      // each message at the patch site rather than where it was logged; the
      // render loop's diagnostics are console breadcrumbs.
      forwardConsole: false,
      // Astro restarts on any changed file named `astro.config.*`, and agent
      // worktrees under `.claude/` each hold a copy.
      watch: {
        ignored: [fileURLToPath(new URL('.claude/**', import.meta.url))],
      },
    },
  },
  markdown: {
    // `build-guide.mjs` emitted plain <pre>, styled by the guide's own palette.
    // Astro's highlighter paints its own near-black background over that.
    syntaxHighlight: false,
    processor: unified({
      // The docs are written with straight quotes and literal em dashes. Astro
      // turns smartypants on by default, which would rewrite the punctuation of
      // every one of them on the way through.
      smartypants: false,
      remarkPlugins: [remarkGuide],
      // The diagrams and the figures are raw HTML in the markdown. rehype-raw
      // parses it into the tree, which is what lets the transforms below be
      // structural rather than regexes over a string of HTML.
      rehypePlugins: [rehypeRaw, rehypeGuide, rehypePostCode],
      remarkRehype: { allowDangerousHtml: true },
    }),
  },
})
