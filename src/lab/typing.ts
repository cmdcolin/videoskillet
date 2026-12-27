// Whether a key press belongs to a field the reader is typing in. A fader keeps
// the focus after a drag and takes no letters or numbers.
export const typing = (target: EventTarget | null) =>
  (target instanceof HTMLInputElement && target.type !== 'range') ||
  target instanceof HTMLTextAreaElement ||
  target instanceof HTMLSelectElement
