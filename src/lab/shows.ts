import guide from './tvGuide.json'

// The stations a reader can run a story on. Each is a channel of the TV guide.
export const SHOWS = [
  { slug: 'fashion', name: 'Fashion', channel: 4 },
  { slug: 'fire', name: 'Fire and nature', channel: 5 },
] as const

const TITLES: Readonly<
  Record<
    string,
    {
      title: string
      creator: string
      licence: string
      url: string
    }
  >
> = guide.shows

// The station a story mixes with the one on screen.
export const otherChannel = (channel: number) =>
  SHOWS.find(s => s.channel !== channel)!.channel

export const anyTake = () => Math.floor(Math.random() * 1000)

export const showOn = (channel: number, take: number) => {
  const cuts = guide.channels.find(c => c.number === channel)?.cuts ?? []
  return TITLES[cuts[take % cuts.length]?.show ?? '']
}

// The clips a station plays, in the order of its reel, by the short name each
// goes under in the clip list.
export const clipNames = (channel: number): string[] => {
  const cuts: readonly { show: string; label?: string }[] =
    guide.channels.find(c => c.number === channel)?.cuts ?? []
  return cuts.map(cut => cut.label ?? TITLES[cut.show]?.title ?? cut.show)
}
