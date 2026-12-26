// Puts a picture on a slot, or the first fallback that takes. A bitmap made
// before a device loss can refuse to copy once the GPU process has been rebuilt
// ("Failed to copy content from external image", seen on Adreno 6xx), and the
// throw would abort whatever was setting the slot up. Returns what the picture
// threw, or null.
export const copyOr = (
  picture: () => void,
  ...fallbacks: (() => void)[]
): unknown => {
  try {
    picture()
    return null
  } catch (e) {
    const [next, ...rest] = fallbacks
    if (next !== undefined) copyOr(next, ...rest)
    return e
  }
}
