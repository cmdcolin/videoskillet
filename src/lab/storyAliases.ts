interface Alias {
  id: string
  params?: Record<string, string>
}

export const ALIASES: ReadonlyMap<string, Alias> = new Map([
  ['loop', { id: 'feedback' }],
  ['huewheel', { id: 'feedback' }],
  ['booth', { id: 'feedback' }],
  ['lumaslip', { id: 'loosecable', params: { lead: 'svideo' } }],
  ['jiggleplug', { id: 'loosecable', params: { lead: 'rca' } }],
  ['bellows', { id: 'audioglitch' }],
  ['warble', { id: 'audioglitch' }],
  ['kickpatch', { id: 'audioglitch' }],
  ['clicker', { id: 'feedback' }],
  ['latecomer', { id: 'feedback' }],
  ['record', { id: 'pedals' }],
  ['bender', { id: 'code' }],
])

export const resolveStory = (id: string): Alias => ALIASES.get(id) ?? { id }
