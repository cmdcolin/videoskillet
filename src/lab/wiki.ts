// Words for the character generator: the opening of a random article on the
// English Wikipedia.

const RANDOM = `https://en.wikipedia.org/w/api.php?${new URLSearchParams({
  action: 'query',
  format: 'json',
  formatversion: '2',
  origin: '*',
  generator: 'random',
  grnnamespace: '0',
  grnlimit: '8',
  prop: 'extracts',
  exintro: '1',
  explaintext: '1',
  exlimit: 'max',
}).toString()}`

export const articleUrl = (title: string) =>
  `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`

// Many articles are a line long. The first of the eight that says more than this
// is the one that plays.
const ENOUGH = 240

// The generator's font has the printable ASCII characters. Accents come off, and
// what stands in brackets goes, which in an opening is dates and pronunciations.
export const plainWords = (text: string) =>
  text
    .replaceAll(/\s*\([^()]*\)/g, '')
    .normalize('NFKD')
    .replaceAll(/[‘’]/g, "'")
    .replaceAll(/[“”]/g, '"')
    .replaceAll(/[–—−]/g, '-')
    .replaceAll(/[^\x20-\x7e\n]/g, '')
    .replaceAll(/\s+/g, ' ')
    .trim()

// As many whole sentences as fit in `most` characters, or as many words of a
// first sentence that is longer.
export const passage = (text: string, most: number) => {
  if (text.length <= most) return text
  const cut = text.slice(0, most + 1)
  const ends = [...cut.matchAll(/[.!?](?= )/g)].at(-1)?.index
  return ends === undefined
    ? cut.replace(/\s+\S*$/, '')
    : cut.slice(0, ends + 1)
}

export interface Article {
  title: string
  text: string
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const articlesIn = (body: unknown): Article[] => {
  const pages =
    isRecord(body) && isRecord(body.query) ? body.query.pages : undefined
  return !Array.isArray(pages)
    ? []
    : pages.flatMap((page: unknown) =>
        isRecord(page) &&
        typeof page.title === 'string' &&
        typeof page.extract === 'string'
          ? [{ title: page.title, text: plainWords(page.extract) }]
          : [],
      )
}

export async function randomArticle(most: number): Promise<Article> {
  const reply = await fetch(RANDOM, { signal: AbortSignal.timeout(8000) })
  if (!reply.ok) throw new Error(`Wikipedia answered ${reply.status}`)
  const found = articlesIn(await reply.json()).filter(a => a.text !== '')
  const longest = found.toSorted((a, b) => b.text.length - a.text.length)
  const picked = found.find(a => a.text.length > ENOUGH) ?? longest[0]
  if (picked === undefined) throw new Error('Wikipedia sent no words')
  return { title: picked.title, text: passage(picked.text, most) }
}
