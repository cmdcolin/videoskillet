// Finding a control, a preset or an experiment from plain words, and the
// nearest valid name to one that does not exist. A script or an AI agent asks
// for a picture ("tape tear", "rolls on the kick") and the words it uses are
// in the help prose more often than in the labels, so every word of the query
// is weighed by how rare it is and by where it was found.

export interface Findable {
  // The identifier, split at its capitals for the search.
  key: string
  label: string
  group: string
  prose: string
  // Other words for it.
  seen?: string
}

const STOP = new Set(
  'a an and are as at be by do for from i in into is it its like make me of off on or so some that the then this to up want when with picture video image screen'.split(
    ' ',
  ),
)

const stem = (word: string) =>
  word.length > 4 ? word.replace(/(ing|ed|es|s)$/, '') : word

// The words of a text, lowercased, with camelCase split and endings trimmed.
export const wordsOf = (text: string): string[] =>
  text
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(w => w.length > 1 && !STOP.has(w))
    .map(stem)

const NAME = 5
const SEEN = 4
const GROUP = 2

// A finder over one list, with the words of every entry worked out on the first
// search.
export function finder<T>(items: readonly T[], about: (item: T) => Findable) {
  let index:
    | {
        item: T
        name: string[]
        seen: string[]
        group: string[]
        prose: string[]
      }[]
    | undefined
  const read = () =>
    (index ??= items.map(item => {
      const { key, label, group, prose, seen = '' } = about(item)
      return {
        item,
        name: [...wordsOf(key), ...wordsOf(label)],
        seen: wordsOf(seen),
        group: wordsOf(group),
        prose: wordsOf(prose),
      }
    }))
  return (query: string, limit: number): T[] => {
    const rows = read()
    const asked = [...new Set(wordsOf(query))]
    const scores = rows.map(() => 0)
    for (const word of asked) {
      const at = rows.map(row =>
        row.name.includes(word)
          ? NAME
          : row.seen.includes(word)
            ? SEEN
            : row.group.includes(word)
              ? GROUP
              : row.prose.includes(word)
                ? 1
                : 0,
      )
      const found = at.filter(n => n > 0).length
      if (found === 0) continue
      const rarity = Math.log(1 + rows.length / found)
      at.forEach((n, i) => {
        scores[i]! += n * rarity
      })
    }
    return rows
      .map((row, i) => ({ item: row.item, score: scores[i]! }))
      .filter(r => r.score > 0)
      .toSorted((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(r => r.item)
  }
}

const letters = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

// Edits to turn one name into the other.
export function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        row[j]! + 1,
        next[j - 1]! + 1,
        row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
    row = next
  }
  return row[b.length]!
}

// The names closest to one that was asked for and does not exist, by spelling.
// Empty when nothing is close.
export function nearest(
  asked: string,
  names: readonly { name: string; label?: string }[],
  limit = 3,
): string[] {
  const want = letters(asked)
  if (want === '' || want.length > 60) return []
  const reach = Math.max(1, Math.floor(want.length / 3))
  return names
    .map(({ name, label }) => ({
      name,
      far: Math.min(
        ...[name, label ?? name].map(n => distance(want, letters(n))),
      ),
    }))
    .filter(n => n.far <= reach)
    .toSorted((a, b) => a.far - b.far)
    .slice(0, limit)
    .map(n => n.name)
}
