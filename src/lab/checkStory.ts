import { nearest } from '../agent/find'
import { resolveStory } from './storyAliases'

// A link to an experiment that does not exist opened the first one and lost the
// board on screen.
export const checkStory = (
  link: string,
  known: readonly { id: string; name: string }[],
) => {
  const asked = new URLSearchParams(link.replace(/^.*?[#?]/, '')).get('story')
  if (asked === null || known.length === 0) return
  const { id } = resolveStory(asked)
  if (known.some(s => s.id === id)) return
  const close = nearest(
    asked,
    known.map(s => ({ name: s.id, label: s.name })),
  )
  throw new Error(
    `No experiment "${asked}".${
      close.length === 0 ? '' : ` Nearest: ${close.join(', ')}.`
    } Experiments are ${known.map(s => s.id).join(', ')}.`,
  )
}
