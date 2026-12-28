import { glob } from 'astro/loaders'
import { defineCollection } from 'astro:content'
import { postSchema } from 'skillet-shared/posts'

import { GUIDE } from './lib/pages.mjs'

// The markdown stays where it is: `docs/` is what GitHub renders.
const docs = defineCollection({
  loader: glob({
    base: 'docs',
    pattern: GUIDE.map(page => `${page.id}.md`),
    generateId: ({ entry }) => entry.replace(/\.md$/, ''),
  }),
})

const posts = defineCollection({
  loader: glob({ base: 'site/posts', pattern: ['*.md', '!CLAUDE.md'] }),
  schema: postSchema,
})

export const collections = { docs, posts }
