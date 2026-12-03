import { gallery } from './demos.mjs'

import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const attr = text => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;')

const tile = demo =>
  `    <td align="center"><a href="${attr(demo.url)}"><img src="public/${demo.still}" alt="${attr(demo.says)}" width="200" /><br />${demo.name}</a></td>`

const row = start =>
  ['  <tr>', ...gallery.slice(start, start + 4).map(tile), '  </tr>'].join('\n')

export const table = [
  '<table>',
  ...Array.from({ length: Math.ceil(gallery.length / 4) }, (_, i) =>
    row(i * 4),
  ),
  '</table>',
].join('\n')

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const readme = readFileSync('README.md', 'utf8')
  writeFileSync(
    'README.md',
    readme.replace(/<table>[\s\S]*<\/table>/, () => table),
  )
}
