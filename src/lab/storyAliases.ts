const ALIASES: Record<string, { id: string; params?: Record<string, string> }> =
  {
    loop: { id: 'feedback' },
    huewheel: { id: 'feedback' },
    booth: { id: 'feedback' },
    lumaslip: { id: 'loosecable', params: { lead: 'svideo' } },
    jiggleplug: { id: 'loosecable' },
    bellows: { id: 'warble' },
    latecomer: { id: 'clicker' },
  }

export const resolveStory = (id: string) => ALIASES[id] ?? { id }
