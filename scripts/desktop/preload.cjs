// The shell's side of the page: one tap on the engine's frames that feeds the
// 2D mirror, the picture window and the outputs, and the OSC verbs.
//
// The frame tap. `setFrameSink` (FrameRead) copies each frame out of the GPU
// inside the frame's own submit and hands it over as a VideoFrame. The tap
// wraps it, so a live take still gets every frame while the shell draws them
// too. With nothing to feed it is not attached.
//
// The 2D mirror. On the Linux dev box Chromium's Vulkan surface fails against
// the X window, the compositor falls back to software, and a WebGPU canvas
// composites as transparent while the engine runs at full rate. A 2D canvas
// laid over the WebGPU one draws each frame, and the software compositor shows
// that. It is on when main.cjs finds compositing in software.
//
// The picture window is a popup of this page, so the frames reach it without
// leaving the renderer. Where Chromium composites on the GPU and the engine has
// `setCopyCanvas`, the engine copies each frame into the popup's canvas on the
// GPU and nothing is read back. Under the mirror, or with an engine that lacks
// it or a browser that refuses the canvas, the popup draws the read-back frames
// on a 2D canvas. The outputs (NDI, the virtual camera) get each frame's
// bytes over a MessagePort to a utility process (outputs.cjs), one frame of
// each kind in flight at a time.
//
// The camera's frames come from the engine's own camera sink where it has one
// (`setCameraSink`): YUYV packed on the GPU at no more than 1280x720, 1.8 MB a
// frame where the RGBA picture at 1920x1080 is 8.3 MB. Copying a frame to
// the utility process blocks this page's main thread for as long as the copy
// takes, so the size is what keeps the camera from slowing the picture. An
// engine without the sink, an older site, sends the camera RGBA instead.
//
// The app gets no pointer to its canvas, so this patches `getContext` in the
// page's world before the page's scripts run and keeps the last canvas asked
// for a WebGPU context.

const { contextBridge, ipcRenderer } = require('electron')

const mirror = process.argv.includes('--vs-mirror=1')
// How an MCP client reaches this install, for the app's Connect an AI agent
// dialog (src/ui/desktopShell.ts).
const agentArg = process.argv.find(a => a.startsWith('--vs-agent='))
const agent =
  agentArg === undefined
    ? undefined
    : JSON.parse(decodeURIComponent(agentArg.slice('--vs-agent='.length)))

// Commands from main.cjs reach the page's world as window messages, with any
// MessagePort they carry.
ipcRenderer.on('vs:cmd', (e, msg) => {
  window.postMessage({ ...msg, vsShell: true }, '*', e.ports)
})

contextBridge.executeInMainWorld({
  args: [mirror, agent],
  func: (mirrorAtStart, agent) => {
    let mirror = mirrorAtStart
    // The picture window starts as about:blank with this preload too.
    if (location.protocol === 'about:') return
    window.vsShell = { desktop: true, mirror, agent }

    let gpuCanvas = null
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      if (type === 'webgpu') gpuCanvas = this
      return getContext.call(this, type, ...rest)
    }

    // The consumers.
    const dst = document.createElement('canvas')
    dst.dataset.vsMirror = ''
    Object.assign(dst.style, { position: 'absolute', pointerEvents: 'none' })
    let mirrorCtx = null
    let out = null
    let stream = null

    // The camera's size: the picture scaled down to fit 1280x720, with an even
    // width.
    const CAMERA_MAX = { width: 1280, height: 720 }
    const cameraSize = () => {
      const w = gpuCanvas?.width ?? 2
      const h = gpuCanvas?.height ?? 1
      const k = Math.min(1, CAMERA_MAX.width / w, CAMERA_MAX.height / h)
      return {
        width: Math.max(2, Math.round(w * k) & ~1),
        height: Math.max(1, Math.round(h * k)),
      }
    }
    let camera = false
    const rgbaWanted = () =>
      stream !== null && (stream.ndi || (stream.vcam && !camera))
    const active = () => mirror || (out !== null && !out.gpu) || rgbaWanted()

    const closeOut = () => {
      if (out?.gpu) engine?.setCopyCanvas?.(null)
      if (out !== null && !out.win.closed) out.win.close()
      out = null
      resink()
    }

    const draw = frame => {
      if (mirror && mirrorCtx !== null) {
        mirrorCtx.drawImage(frame, 0, 0, dst.width, dst.height)
      }
      if (out !== null && !out.gpu) {
        if (out.win.closed) {
          out = null
          queueMicrotask(resink)
        } else {
          const { canvas, ctx } = out
          if (canvas.width !== frame.displayWidth)
            canvas.width = frame.displayWidth
          if (canvas.height !== frame.displayHeight)
            canvas.height = frame.displayHeight
          ctx.drawImage(frame, 0, 0)
        }
      }
      if (rgbaWanted() && !stream.inflight) {
        const s = stream
        s.inflight = true
        const copy = frame.clone()
        const { width, height } = copy.visibleRect
        const buffer = new ArrayBuffer(copy.allocationSize())
        copy
          .copyTo(buffer)
          .then(() => {
            // Copied rather than transferred: Electron's MessagePortMain
            // reads a transferred ArrayBuffer as null.
            s.port.postMessage({ width, height, format: copy.format, buffer })
          })
          .catch(() => {
            s.inflight = false
          })
          .finally(() => copy.close())
      }
    }

    // The app's own sink, for a live take. Frames go to both while it is set.
    let appSink = null
    let appSize = null
    let engine = null
    let set = null
    let size = ''

    const own = {
      frame: frame => {
        draw(frame)
        frame.close()
      },
      fail: () => {},
    }
    const tee = sink => ({
      frame: (frame, at) => {
        draw(frame)
        sink.frame(frame, at)
      },
      fail: m => sink.fail(m),
    })
    const canvasSize = () => ({
      width: gpuCanvas?.width ?? 1,
      height: gpuCanvas?.height ?? 1,
    })

    const cameraSink = {
      frame: bytes => {
        const s = stream
        if (s === null || s.camInflight) return
        s.camInflight = true
        const { width, height } = camSize
        s.port.postMessage({
          width,
          height,
          format: 'YUYV',
          buffer: bytes.slice().buffer,
        })
      },
      fail: () => {},
    }
    let camSize = { width: 0, height: 0 }

    // The camera sink follows the engine, the picture's size and whether the
    // camera is on.
    function recam() {
      const want =
        stream?.vcam === true && typeof engine?.setCameraSink === 'function'
      const next = want ? cameraSize() : null
      if (
        want === camera &&
        (!want ||
          (next.width === camSize.width && next.height === camSize.height))
      )
        return
      if (camera && !want) engine?.setCameraSink?.(null, camSize)
      camera = want
      if (want) {
        camSize = next
        engine.setCameraSink(cameraSink, next)
      }
    }

    function resink() {
      recam()
      if (set === null) return
      if (appSink !== null) set(active() ? tee(appSink) : appSink, appSize)
      else set(active() ? own : null, canvasSize())
    }

    const install = vf => {
      set = vf.setFrameSink.bind(vf)
      vf.setFrameSink = (sink, sinkSize) => {
        appSink = sink
        appSize = sinkSize
        resink()
      }
      engine = vf
    }

    // Follow the engine across rebuilds and the canvas across resizes. The
    // sink is re-sized only while no take holds it.
    const follow = () => {
      const vf = window.vf
      const canvas = gpuCanvas
      if (vf === undefined || canvas === null || !canvas.isConnected) return
      if (mirror) {
        mirrorCtx ??= dst.getContext('2d', {
          alpha: false,
          desynchronized: true,
        })
        if (dst.parentElement !== canvas.parentElement) canvas.after(dst)
        Object.assign(dst.style, {
          left: `${canvas.offsetLeft}px`,
          top: `${canvas.offsetTop}px`,
          width: `${canvas.offsetWidth}px`,
          height: `${canvas.offsetHeight}px`,
        })
      }
      const now = `${canvas.width}x${canvas.height}`
      if (vf !== engine || (now !== size && appSink === null)) {
        if (vf !== engine) {
          install(vf)
          camera = false
          if (out?.gpu) copyTo(out.canvas)
        }
        dst.width = canvas.width
        dst.height = canvas.height
        size = now
        resink()
      } else recam()
      if (out !== null && out.win.closed) closeOut()
    }
    setInterval(follow, 200)

    // Hand the engine the popup's canvas, and say whether it took it.
    const copyTo = canvas => {
      if (mirror || typeof engine?.setCopyCanvas !== 'function') return false
      try {
        engine.setCopyCanvas(canvas)
        return true
      } catch (e) {
        console.log(`[shell] picture window: GPU copy refused: ${e.message}`)
        return false
      }
    }

    const openOut = () => {
      if (out !== null && !out.win.closed) return
      const win = window.open('', 'vs-output')
      if (win === null) return
      const doc = win.document
      doc.title = 'videoskillet picture'
      doc.body.style.cssText =
        'margin:0;background:#000;overflow:hidden;cursor:none'
      fillOut(win)
    }

    // Give the picture window a canvas, and the way frames reach it: the GPU
    // copy where it can, the read-back frames otherwise.
    const fillOut = win => {
      if (out?.gpu) engine?.setCopyCanvas?.(null)
      const doc = win.document
      const make = () => {
        const canvas = doc.createElement('canvas')
        canvas.style.cssText =
          'width:100vw;height:100vh;object-fit:contain;display:block'
        doc.body.replaceChildren(canvas)
        return canvas
      }
      const canvas = make()
      if (copyTo(canvas)) {
        out = { win, canvas, gpu: true }
      } else {
        // A canvas that has given out a WebGPU context cannot give a 2D one.
        const flat = make()
        out = {
          win,
          canvas: flat,
          ctx: flat.getContext('2d', { alpha: false }),
        }
      }
      console.log(
        `[shell] picture window: ${out.gpu ? 'GPU copy' : 'read-back frames'}`,
      )
      resink()
    }

    // OSC. Every address starts /vs/. Knobs take 0 to 1 and scale onto the
    // slider's range; `set` takes the control's own value.
    let ranges = null
    const rangeOf = key => {
      if (ranges === null && window.vfBoard?.controls !== undefined) {
        ranges = new Map(window.vfBoard.controls().map(r => [r.key, r]))
      }
      return ranges?.get(key)
    }
    const num = a => (typeof a === 'boolean' ? (a ? 1 : 0) : Number(a))
    const PIN_VERBS = new Set([
      'set',
      'toggle',
      'rate',
      'depth',
      'strike',
      'auto',
      'patch',
    ])
    const STEP_VERBS = new Set(['set', 'toggle', 'reset', 'play'])
    const osc = (address, args) => {
      const [root, verb, name] = address.split('/').filter(Boolean)
      if (root !== 'vs') return
      const vf = window.vf
      const a = args[0]
      if (verb === 'knob') {
        const r = rangeOf(name)
        if (r === undefined || vf === undefined) return
        const t = Math.min(1, Math.max(0, num(a)))
        const steps = Math.round((t * (r.max - r.min)) / r.step)
        vf.setControl(name, Math.min(r.max, r.min + steps * r.step))
      } else if (verb === 'set') {
        if (rangeOf(name) !== undefined) vf?.applyControls({ [name]: num(a) })
      } else if (verb === 'preset') {
        window.vfBoard?.apply(
          `#preset=${encodeURIComponent(String(name ?? a))}`,
        )
      } else if (verb === 'board') {
        window.vfBoard?.apply(String(a))
      } else if (verb === 'demo') {
        const want = String(name ?? a).toLowerCase()
        const demo = window.vfBoard
          ?.demos()
          .find(d => d.name.toLowerCase() === want)
        if (demo !== undefined) window.vfBoard.apply(demo.link)
      } else if (verb === 'fire') {
        vf?.fireMod(
          a === undefined ? undefined : num(a) - 1,
          args[1] === undefined ? undefined : num(args[1]),
        )
      } else if (verb === 'hit') {
        window.vfLab?.hit?.(String(name ?? a))
      } else if (verb === 'lab') {
        window.vfLab?.apply(String(a))
      } else if (verb === 'pins' && PIN_VERBS.has(name)) {
        // set takes the pins as one list; auto takes a switch.
        const pins = window.vfLab?.pins
        if (name === 'set') pins?.set(args.map(String))
        else if (name === 'auto') pins?.auto(num(a) !== 0)
        else pins?.[name]?.(...args)
      } else if (verb === 'steps' && STEP_VERBS.has(name)) {
        // set takes a voice and its steps: /vs/steps/set kick 1 5 9 13.
        const steps = window.vfLab?.steps
        if (name === 'set') steps?.set(String(a), args.slice(1).map(num))
        else steps?.[name]?.(...args)
      }
    }

    window.addEventListener('message', e => {
      const m = e.data
      if (e.source !== window || m?.vsShell !== true) return
      if (m.type === 'osc') osc(m.address, m.args)
      else if (m.type === 'picture') {
        if (m.open) openOut()
        else closeOut()
      } else if (m.type === 'mirror') {
        if (m.on === mirror) return
        mirror = m.on
        window.vsShell.mirror = mirror
        if (!mirror) dst.remove()
        if (out !== null && !out.win.closed) fillOut(out.win)
        resink()
        console.log(`[shell] 2D mirror ${mirror ? 'on' : 'off'}`)
      } else if (m.type === 'outputs') {
        if (stream !== null) {
          stream.ndi = m.ndi === true
          stream.vcam = m.vcam === true
        }
        resink()
      } else if (m.type === 'stream') {
        const port = e.ports[0]
        if (port === undefined) {
          stream?.port.close()
          stream = null
        } else {
          const s = {
            port,
            inflight: false,
            camInflight: false,
            ndi: m.ndi === true,
            vcam: m.vcam === true,
          }
          port.onmessage = r => {
            if (!r.data?.ack) return
            if (r.data.yuyv) s.camInflight = false
            else s.inflight = false
          }
          stream?.port.close()
          stream = s
        }
        resink()
      }
    })

    if (mirror) {
      console.log('[shell] 2D mirror on: Chromium is compositing in software')
    }
  },
})
