export type Contact = 'pin' | 'shield'

export const isBad = (mode: number, contact: Contact) =>
  contact === 'pin'
    ? mode < 0.5 || (mode > 1.5 && mode < 2.5)
    : mode > 0.5 && mode < 2.5

export function toggledMode(mode: number, contact: Contact) {
  const pin = isBad(mode, 'pin') !== (contact === 'pin')
  const shield = isBad(mode, 'shield') !== (contact === 'shield')
  return pin && shield ? 2 : pin ? 0 : shield ? 1 : mode
}
