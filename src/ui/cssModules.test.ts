import { describe, expect, it } from 'vitest'

import { TRACK_FIT } from './format'

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

// CSS modules are typed as Record<string, string>, so `styles.thisIsAtypo`
// compiles fine and resolves to undefined at runtime — the element just renders
// unstyled, and nothing fails until someone looks at that particular corner of
// the UI. That is the whole risk in moving a rule from one module to another,
// and it is a static question: does every class a component reaches for exist
// in the file it imported?

const SRC = resolve(import.meta.dirname, '..')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const path = join(dir, e.name)
    return e.isDirectory()
      ? sourceFiles(path)
      : /\.tsx?$/.test(e.name) && !e.name.endsWith('.test.ts')
        ? [path]
        : []
  })
}

function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const path = join(dir, e.name)
    if (e.isDirectory()) return cssFiles(path)
    return e.name.endsWith('.css') ? [path] : []
  })
}

function siteFiles(dir = join(SRC, '..', 'site')): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const path = join(dir, e.name)
    if (e.isDirectory()) return siteFiles(path)
    return /\.(css|astro)$/.test(e.name) ? [path] : []
  })
}

// `composes: bare from './ui.module.css'` — the name pulled in, and from where.
// Both passes below have to know about these: the path is a string with dots in
// it, so left in place `./ui.module.css` reads as definitions of `.module` and
// `.css`, and the name is a use of the *other* sheet's class that no component
// spells out.
const COMPOSES = /composes:\s*([\w\s-]+?)\s+from\s+'([^']+)'\s*;/g

// The same goes for the name of a file in a `url()`.
function stripComposes(css: string): string {
  return css
    .replaceAll(COMPOSES, '')
    .replaceAll(/composes:[^;]*;/g, '')
    .replaceAll(/url\([^)]*\)/g, 'none')
}

// Class names a stylesheet defines. Comments go first so a name mentioned in
// prose doesn't count as a definition.
function definedClasses(css: string): Set<string> {
  const code = stripComposes(css.replaceAll(/\/\*[\s\S]*?\*\//g, ''))
  return new Set([...code.matchAll(/\.(-?[A-Za-z_][\w-]*)/g)].map(m => m[1]!))
}

// What a sheet reaches for in another sheet, as `<abs path>:<class>` — the same
// key the tsx scan produces, so a composed primitive counts as referenced.
function composedClasses(css: string, file: string): string[] {
  return [...css.matchAll(COMPOSES)].flatMap(m =>
    m[1]!.split(/\s+/).map(name => `${resolve(dirname(file), m[2]!)}:${name}`),
  )
}

// Every `import styles from './X.module.css'` in a file, as identifier -> path.
function moduleImports(src: string, file: string) {
  return [
    ...src.matchAll(/import\s+(\w+)\s+from\s+'([^']+\.module\.css)'/g),
  ].map(m => ({ ident: m[1], path: resolve(dirname(file), m[2]!) }))
}

// Usage scanning has to skip the import lines, or `from './ui.module.css'`
// reads as a use of a class called `module` on the identifier `ui`.
const withoutImports = (src: string) => src.replaceAll(/^import\s[^\n]*$/gm, '')

const files = sourceFiles(SRC)

describe('css modules', () => {
  it('finds the components that import one', () => {
    // a guard on the scan itself: a broken glob silently passes everything
    expect(
      files.filter(f => moduleImports(readFileSync(f, 'utf8'), f).length > 0)
        .length,
    ).toBeGreaterThan(15)
  })

  it.each(files.map(f => relative(SRC, f)))(
    '%s uses only classes that exist',
    rel => {
      const file = join(SRC, rel)
      const src = withoutImports(readFileSync(file, 'utf8'))
      const missing: string[] = []
      for (const { ident, path } of moduleImports(
        readFileSync(file, 'utf8'),
        file,
      )) {
        const defined = definedClasses(readFileSync(path, 'utf8'))
        const used = [
          ...src.matchAll(new RegExp(String.raw`\b${ident}\.(\w+)\b`, 'g')),
        ].map(m => m[1]!)
        for (const name of used) {
          if (!defined.has(name))
            missing.push(`${ident}.${name} (${relative(SRC, path)})`)
        }
      }
      expect(missing).toEqual([])
    },
  )

  it('has no class no component references', () => {
    // Dead rules outlive the markup that used them; .title survived a redesign
    // this way. A class only ever named by another selector (.a .b) still shows
    // up as defined *and* is not referenced from tsx — hence the second pass
    // over the stylesheets themselves. A shared primitive reached by `composes`
    // is the same case one file further out: ui.module.css's .bare is never
    // spelled `ui.bare` anywhere, and it is not dead.
    const dead: string[] = []
    const referenced = new Set<string>()
    const sheets = new Set<string>()
    for (const file of files) {
      const raw = readFileSync(file, 'utf8')
      const src = withoutImports(raw)
      for (const { ident, path } of moduleImports(raw, file)) {
        sheets.add(path)
        for (const m of src.matchAll(
          new RegExp(String.raw`\b${ident}\.(\w+)\b`, 'g'),
        )) {
          referenced.add(`${path}:${m[1]}`)
        }
      }
    }
    // Second sweep, once every sheet is known: a sheet can compose from one no
    // component imports directly.
    for (const path of sheets) {
      for (const key of composedClasses(readFileSync(path, 'utf8'), path)) {
        referenced.add(key)
        sheets.add(key.slice(0, key.lastIndexOf(':')))
      }
    }
    for (const path of sheets) {
      const css = stripComposes(
        readFileSync(path, 'utf8').replaceAll(/\/\*[\s\S]*?\*\//g, ''),
      )
      // a name used as a descendant/compound part is spoken for by the sheet
      const usedBySheet = new Set(
        [
          ...css.matchAll(
            /\.(-?[A-Za-z_][\w-]*)[^,{]*[\s.>+~]\.(-?[A-Za-z_][\w-]*)/g,
          ),
        ].flatMap(m => [m[1], m[2]]),
      )
      for (const name of definedClasses(css)) {
        if (!referenced.has(`${path}:${name}`) && !usedBySheet.has(name)) {
          dead.push(`${relative(SRC, path)} .${name}`)
        }
      }
    }
    expect(dead).toEqual([])
  })

  // The pass above only sees classes, and a token is the other half of the
  // stylesheet. --amber outlived its last caller this way: still declared, still
  // carrying a comment explaining what it was for, referenced nowhere — which is
  // worse than a dead class, because the comment reads as documentation of a
  // decision the app no longer makes.
  it('declares no token nothing reads', () => {
    // tokens.css is shared with bender and read by the site as well, so the
    // site's sheets and pages count as readers of it. So do the package's own
    // sheets, which the site's layouts inline: site.css is the only reader of
    // the reading scale's largest steps.
    const theme = [
      join(SRC, 'theme.css'),
      join(SRC, '..', 'node_modules/skillet-shared/dist/tokens.css'),
    ]
      .map(path => readFileSync(path, 'utf8'))
      .join('\n')
    const declared = [
      ...theme
        .replaceAll(/\/\*[\s\S]*?\*\//g, '')
        .matchAll(/^\s*(--[\w-]+):/gm),
    ].map(m => m[1])
    expect(declared.length).toBeGreaterThan(20)

    // Every stylesheet plus every component, since a token can also be read
    // from an inline style on an element. The theme counts as a reader of
    // itself — --mono-blocks falls back through var(--mono) — and only `var(…)`
    // is a use, so a token's own declaration line never props it up.
    const readers = [
      theme,
      ...files.map(f => readFileSync(f, 'utf8')),
      ...[...sheetPaths()].map(p => readFileSync(p, 'utf8')),
      ...siteFiles().map(f => readFileSync(f, 'utf8')),
      ...['base.css', 'footer.css', 'site.css'].map(f =>
        readFileSync(
          join(SRC, '..', 'node_modules/skillet-shared/css', f),
          'utf8',
        ),
      ),
    ].join('\n')

    const uses = new Set(
      [...readers.matchAll(/var\(\s*(--[\w-]+)/g)].map(m => m[1]),
    )
    expect(declared.filter(t => !uses.has(t))).toEqual([])
  })

  // The reverse drift: a sheet reads a token that nothing declares. The
  // declaration is invalid at computed-value time, so a colour inherits and a
  // background or fill draws nothing, with no error anywhere. --muted was read
  // in seven places this way. A `var()` with a fallback is exempt, and so is a
  // property a component sets in an inline style, which shows up in TSX as the
  // quoted name or as `--name:`.
  it('reads no token nothing declares', () => {
    const css = [
      ...cssFiles(SRC),
      join(SRC, '..', 'node_modules/skillet-shared/dist/tokens.css'),
      join(SRC, '..', 'node_modules/skillet-shared/css/base.css'),
    ].map(path => readFileSync(path, 'utf8'))
    // Comments come out of the sheets only: in TSX a glob such as 'src/**/x'
    // opens what the pattern reads as a comment and swallows the code after it.
    const declarers = [
      css.join('\n').replaceAll(/\/\*[\s\S]*?\*\//g, ''),
      ...files.map(f => readFileSync(f, 'utf8')),
    ].join('\n')
    const declared = new Set(
      [...declarers.matchAll(/['"`]?(--[\w-]+)['"`]?\s*[:,\]]/g)].map(
        m => m[1],
      ),
    )
    const undeclared = new Set(
      [
        ...css
          .join('\n')
          .replaceAll(/\/\*[\s\S]*?\*\//g, '')
          .matchAll(/var\(\s*(--[\w-]+)\s*\)/g),
      ]
        .map(m => m[1]!)
        .filter(t => !declared.has(t)),
    )
    expect([...undeclared]).toEqual([])
  })

  // The third thing a stylesheet can drift from: a number some TypeScript is
  // doing arithmetic over. choicesFitTrack decides whether a mode switch renders
  // on its control's own line or stacked under it, and it decides that by adding
  // up four values declared in CSS — a track column's floor, and a toggle
  // button's padding, border and gap. Nothing fails when one of them changes in
  // the sheet: the predicate keeps using the old figure, and it fails *open*,
  // admitting a switch that then overflows the column it was measured against.
  // So read each one back out of the sheet it was copied from.
  it('keeps the mode-switch fit test in step with the CSS it measures', () => {
    // A declaration from a rule addressed by its bare class — `.button {`, never
    // `.button:hover {`, so a state variant cannot answer for the base.
    const decl = (css: string, sel: string, prop: string) => {
      const rule = new RegExp(String.raw`\.${sel}\s*\{([^}]*)\}`).exec(css)
      const found =
        rule === null
          ? null
          : new RegExp(String.raw`\b${prop}:\s*([^;]+);`).exec(rule[1]!)
      return found === null ? null : found[1]!.replaceAll(/\s+/g, ' ').trim()
    }
    const px = (value: string | null) => {
      const m = value === null ? null : /(-?[\d.]+)px/.exec(value)
      return m === null ? null : Number(m[1])
    }
    const toggle = readFileSync(
      join(SRC, 'ui/ToggleButtonGroup.module.css'),
      'utf8',
    )
    const ui = readFileSync(join(SRC, 'ui/ui.module.css'), 'utf8')
    const slider = readFileSync(join(SRC, 'ui/Slider.module.css'), 'utf8')

    // padding: 4px 5px — the horizontal half is what a group spends per option
    const padding = decl(toggle, 'button', 'padding')
    expect(padding).not.toBeNull()
    expect(px((padding ?? '').split(' ')[1] ?? null)).toBe(TRACK_FIT.buttonPadX)
    // .button composes `filled` from ui.module.css, which is where border lives
    expect(px(decl(ui, 'filled', 'border'))).toBe(TRACK_FIT.buttonBorder)
    expect(px(decl(toggle, 'group', 'gap'))).toBe(TRACK_FIT.gap)

    // .row's second column: minmax(0, 1.2fr) minmax(5.5rem, 0.85fr) minmax(…)
    const columns = decl(slider, 'row', 'grid-template-columns')
    const floors = [...(columns ?? '').matchAll(/minmax\(\s*([^,]+),/g)].map(
      m => m[1],
    )
    expect(floors).toHaveLength(3)
    expect(floors[1]).toBe(`${TRACK_FIT.floorRem}rem`)
  })
})

// every .module.css any component imports, plus any they compose from
function sheetPaths(): Set<string> {
  const out = new Set<string>()
  for (const file of files) {
    const raw = readFileSync(file, 'utf8')
    for (const { path } of moduleImports(raw, file)) out.add(path)
  }
  // The spread is load-bearing and the rule is wrong about it: the loop adds to
  // `out` as it goes, so iterating the set directly would feed the entries it
  // just appended — class-name prefixes, not paths — straight back into
  // readFileSync. A copy is the point.
  // oxlint-disable-next-line unicorn/no-useless-spread
  for (const path of [...out]) {
    for (const key of composedClasses(readFileSync(path, 'utf8'), path)) {
      out.add(key.slice(0, key.lastIndexOf(':')))
    }
  }
  return out
}
