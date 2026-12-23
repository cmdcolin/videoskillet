// Static WGSL validation. Every shader is only compiled at runtime inside the
// browser's WebGPU implementation, so a typo survives until the app runs. Here
// we prepend the same generated PRELUDE the engine uses and compile each shader
// with both browsers' compilers: naga (Firefox) and Tint (Chrome, headless on
// SwiftShader). Each check skips locally when its compiler is missing, or when
// Chrome finds no WebGPU adapter; CI has both, so the checks are enforced there.

import puppeteer, { type Browser } from 'puppeteer-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { CHROME } from '../../../scripts/browser.mjs'
import { BOX_LIB } from './boxlib'
import { PRELUDE } from './prelude'
import arcFace from './shaders/arc_face.wgsl?raw'
import arcGlow from './shaders/arc_glow.wgsl?raw'
import arcPath from './shaders/arc_path.wgsl?raw'
import arcRun from './shaders/arc_run.wgsl?raw'
import arcSheet from './shaders/arc_sheet.wgsl?raw'
import blitExt from './shaders/blit_ext.wgsl?raw'
import blitTex from './shaders/blit_tex.wgsl?raw'
import burnFace from './shaders/burn_face.wgsl?raw'
import burnFilm from './shaders/burn_film.wgsl?raw'
import burst from './shaders/burst.wgsl?raw'
import buzzTap from './shaders/buzz_tap.wgsl?raw'
import cable from './shaders/cable.wgsl?raw'
import camera from './shaders/camera.wgsl?raw'
import caption from './shaders/caption.wgsl?raw'
import channel from './shaders/channel.wgsl?raw'
import chromaExtract from './shaders/chroma_extract.wgsl?raw'
import chyron from './shaders/chyron.wgsl?raw'
import compose from './shaders/compose.wgsl?raw'
import composeB from './shaders/compose_b.wgsl?raw'
import copier from './shaders/copier.wgsl?raw'
import crtFace from './shaders/crt_face.wgsl?raw'
import decode from './shaders/decode.wgsl?raw'
import desk from './shaders/desk.wgsl?raw'
import desk_slow from './shaders/desk_slow.wgsl?raw'
import dish from './shaders/dish.wgsl?raw'
import encodeChromaB from './shaders/encode_chroma_b.wgsl?raw'
import encodeComposite from './shaders/encode_composite.wgsl?raw'
import encodeCompositeB from './shaders/encode_composite_b.wgsl?raw'
import enhancer from './shaders/enhancer.wgsl?raw'
import fbComposite from './shaders/fb_composite.wgsl?raw'
import feed from './shaders/feed.wgsl?raw'
import grainBake from './shaders/grain_bake.wgsl?raw'
import lineAnalyze from './shaders/line_analyze.wgsl?raw'
import lineLoop from './shaders/line_loop.wgsl?raw'
import lineLoopIn from './shaders/line_loop_in.wgsl?raw'
import lineLoopOut from './shaders/line_loop_out.wgsl?raw'
import liquidCarry from './shaders/liquid_carry.wgsl?raw'
import liquidFace from './shaders/liquid_face.wgsl?raw'
import liquidFlow from './shaders/liquid_flow.wgsl?raw'
import meltFace from './shaders/melt_face.wgsl?raw'
import meltRun from './shaders/melt_run.wgsl?raw'
import misfire from './shaders/misfire.wgsl?raw'
import mixB from './shaders/mix_b.wgsl?raw'
import oilFace from './shaders/oil_face.wgsl?raw'
import oilWave from './shaders/oil_wave.wgsl?raw'
import osd from './shaders/osd.wgsl?raw'
import osdSync from './shaders/osd_sync.wgsl?raw'
import present from './shaders/present.wgsl?raw'
import relock from './shaders/relock.wgsl?raw'
import rescale from './shaders/rescale.wgsl?raw'
import storePrev from './shaders/store_prev.wgsl?raw'
import subjectKey from './shaders/subject_key.wgsl?raw'
import sync from './shaders/sync.wgsl?raw'
import syncMeasure from './shaders/sync_measure.wgsl?raw'
import timebase from './shaders/timebase.wgsl?raw'
import underDown from './shaders/under_down.wgsl?raw'
import vir from './shaders/vir.wgsl?raw'

import type { AddressInfo } from 'node:net'

import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const SHADERS: Record<string, string> = {
  blit_ext: blitExt,
  blit_tex: blitTex,
  burst: BOX_LIB + burst,
  subject_key: BOX_LIB + subjectKey,
  arc_face: BOX_LIB + arcFace,
  arc_glow: BOX_LIB + arcGlow,
  arc_path: BOX_LIB + arcPath,
  arc_run: BOX_LIB + arcRun,
  arc_sheet: BOX_LIB + arcSheet,
  burn_face: BOX_LIB + burnFace,
  burn_film: BOX_LIB + burnFilm,
  copier: BOX_LIB + copier,
  liquid_carry: BOX_LIB + liquidCarry,
  liquid_face: BOX_LIB + liquidFace,
  liquid_flow: BOX_LIB + liquidFlow,
  melt_face: BOX_LIB + meltFace,
  melt_run: BOX_LIB + meltRun,
  buzz_tap: buzzTap,
  cable,
  camera,
  caption,
  channel,
  chroma_extract: chromaExtract,
  chyron,
  compose,
  compose_b: composeB,
  crt_face: crtFace,
  decode,
  encode_chroma_b: encodeChromaB,
  encode_composite: encodeComposite,
  encode_composite_b: encodeCompositeB,
  desk,
  desk_slow,
  dish,
  enhancer,
  fb_composite: fbComposite,
  feed,
  grain_bake: grainBake,
  line_analyze: lineAnalyze,
  line_loop: lineLoop,
  misfire,
  relock,
  line_loop_in: lineLoopIn,
  line_loop_out: lineLoopOut,
  mix_b: mixB,
  oil_face: BOX_LIB + oilFace,
  oil_wave: BOX_LIB + oilWave,
  osd,
  osd_sync: osdSync,
  present,
  rescale,
  store_prev: storePrev,
  sync,
  sync_measure: syncMeasure,
  timebase,
  under_down: underDown,
  vir,
}

const hasNaga = ((): boolean => {
  try {
    execFileSync('naga', ['--version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})()

const dir = hasNaga ? mkdtempSync(join(tmpdir(), 'wgsl-')) : ''

// Comments would otherwise count as uses and mask the very thing the binding
// checks look for — a dead binding's own explanatory comment names it.
const stripComments = (text: string) =>
  text.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '')

// WebGPU's default per-stage limits. initGpu asks for no more than these.
const STAGE_LIMITS = [
  { what: 'storage buffers', decl: /var<storage\b/g, limit: 8 },
  { what: 'storage textures', decl: /:\s*texture_storage_/g, limit: 4 },
]

describe('WGSL shaders pass naga validation', () => {
  it('naga must be installed under CI', () => {
    // Locally naga is optional and the per-shader checks below skip without it.
    // CI installs it, so a missing binary there would silently skip the whole
    // validation — fail loudly instead of passing a green build that checked
    // nothing.
    if (process.env.CI !== undefined)
      expect(hasNaga, 'naga not found on PATH in CI').toBe(true)
  })

  it('covers every shader on disk', () => {
    // The map above is hand-kept, so a new .wgsl silently goes unvalidated —
    // exactly how compose_b escaped. Pin it to the directory instead.
    const shaderDir = new URL('./shaders/', import.meta.url)
    const onDisk = readdirSync(shaderDir)
      .filter(f => f.endsWith('.wgsl'))
      .map(f => f.replace(/\.wgsl$/, ''))
    expect(Object.keys(SHADERS).toSorted()).toEqual(onDisk.toSorted())
  })

  // Naga cannot catch this one: a shader that declares a binding and never
  // reads it is perfectly valid WGSL, but WebGPU derives the bind group layout
  // from *statically used* resources only, so the unread binding is dropped and
  // a bind group supplying it fails validation against the layout its own
  // pipeline produced. That surfaces at runtime as "BindGroup with '' label is
  // invalid" on set_bind_group, nowhere near the shader that caused it.
  it('declares no binding it does not read', () => {
    for (const [name, src] of Object.entries(SHADERS)) {
      const body = stripComments(src)
      const decls = [
        ...body.matchAll(
          /@group\(\d+\)\s*@binding\(\d+\)\s*var(?:<[^>]*>)?\s+(\w+)\s*:/g,
        ),
      ]
      expect(decls.length, `${name} declares no bindings`).toBeGreaterThan(0)
      for (const [decl, binding] of decls) {
        const uses = body
          .replace(decl, '')
          .match(new RegExp(`\\b${binding}\\b`, 'g'))
        expect(
          uses?.length ?? 0,
          `${name}: binding \`${binding}\` is never read`,
        ).toBeGreaterThan(0)
      }
    }
  })

  // Naga does not check limits, and the Chrome suite below that does only runs
  // where Chrome is installed. decode.wgsl sits at the storage buffer limit.
  // Counted per module, so a module whose entry points use different subsets
  // is held to the sum of them.
  it('stays within the default per-stage binding limits', () => {
    for (const [name, src] of Object.entries(SHADERS)) {
      const body = stripComments(src)
      for (const { what, decl, limit } of STAGE_LIMITS) {
        expect(
          body.match(decl)?.length ?? 0,
          `${name}: ${what}`,
        ).toBeLessThanOrEqual(limit)
      }
    }
  })

  for (const [name, src] of Object.entries(SHADERS)) {
    it.runIf(hasNaga)(name, () => {
      const file = join(dir, `${name}.wgsl`)
      writeFileSync(file, PRELUDE + src)
      // naga exits non-zero and prints a diagnostic on any validation error;
      // surface that text in the assertion when it throws.
      try {
        execFileSync('naga', [file], { stdio: 'pipe' })
      } catch (e) {
        const err = e as { stderr?: Buffer; stdout?: Buffer }
        expect.fail(
          `${name}.wgsl failed naga validation:\n${String(err.stderr ?? '')}${String(err.stdout ?? '')}`,
        )
      }
    })
  }
})

const chrome = String(CHROME)
const hasChrome = existsSync(chrome)

// Tint runs a uniformity analysis that naga skips: a `workgroupBarrier` after an
// early return keyed on `global_invocation_id` passes naga, and in Chrome it
// fails the module, the pipeline built from it, and every bind group taken from
// that pipeline's layout. Pipelines are built too, which checks each shader's
// bindings against the default limits the engine's device runs under.
describe('WGSL shaders compile in Chrome', () => {
  it('Chrome must be installed under CI', () => {
    if (process.env.CI !== undefined)
      expect(hasChrome, `Chrome not found at ${chrome} in CI`).toBe(true)
  })

  let browser: Browser | undefined
  let server: Server | undefined
  let failures: Record<string, string> | null = null

  beforeAll(async () => {
    if (!hasChrome) return
    server = createServer((_, res) => res.end('<!doctype html>'))
    await new Promise<void>(resolve => server?.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as AddressInfo
    browser = await puppeteer.launch({
      executablePath: chrome,
      headless: true,
      args: [
        '--enable-unsafe-webgpu',
        '--use-webgpu-adapter=swiftshader',
        // Chrome 159 hands out no software adapter without this.
        '--enable-unsafe-swiftshader',
        '--no-sandbox',
      ],
    })
    const page = await browser.newPage()
    // WebGPU needs a secure context, which about:blank is not.
    await page.goto(`http://127.0.0.1:${port}/`)
    const sources = Object.fromEntries(
      Object.entries(SHADERS).map(([name, src]) => [name, PRELUDE + src]),
    )
    failures = await page.evaluate(async shaders => {
      const adapter = await navigator.gpu.requestAdapter()
      if (!adapter) return null
      const device = await adapter.requestDevice()
      const out: Record<string, string> = {}
      for (const [name, code] of Object.entries(shaders)) {
        device.pushErrorScope('validation')
        const module = device.createShaderModule({ code })
        const moduleError = await device.popErrorScope()
        if (moduleError) {
          out[name] = moduleError.message
          continue
        }
        for (const [, entryPoint] of code.matchAll(
          /@compute[^\n]*\n\s*fn\s+(\w+)/g,
        )) {
          device.pushErrorScope('validation')
          device.createComputePipeline({
            layout: 'auto',
            compute: { module, entryPoint },
          })
          const pipelineError = await device.popErrorScope()
          if (pipelineError)
            out[name] = `${entryPoint}: ${pipelineError.message}`
        }
      }
      return out
    }, sources)
  }, 60_000)

  afterAll(async () => {
    await browser?.close()
    server?.close()
  })

  it('Chrome must find a WebGPU adapter under CI', () => {
    if (process.env.CI !== undefined && hasChrome)
      expect(failures, 'no WebGPU adapter in headless Chrome').not.toBeNull()
  })

  for (const name of Object.keys(SHADERS)) {
    it.runIf(hasChrome)(name, ctx => {
      if (failures === null) ctx.skip()
      else
        expect(failures[name], `${name}.wgsl failed in Chrome`).toBeUndefined()
    })
  }
})
