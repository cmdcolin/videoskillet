// The desktop shell: videoskillet.com in an Electron window, with what a page
// cannot do on its own. README.md covers each feature.
//
//   cd scripts/desktop && npm install && npm start
//
// The shell loads the live site, so every deploy reaches it without a new
// shell, and the site's service worker keeps the app opening offline once it
// has loaded.
//
// --url=<url> loads another server, such as `pnpm dev` at
// http://localhost:5199/app/. --local serves the repo's dist/ (or --dist=<dir>)
// from app://videoskillet/, for a build that has not been deployed.
// --mirror and --no-mirror force the 2D mirror on or off (preload.cjs); by
// default it is on when Chromium reports software compositing.

const {
  app,
  BrowserWindow,
  Menu,
  clipboard,
  dialog,
  MessageChannelMain,
  desktopCapturer,
  net,
  protocol,
  screen,
  session,
  shell,
  utilityProcess,
} = require('electron')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const agent = require('./agent.cjs')
const osc = require('./osc.cjs')

// One name for the source run and the package, so both keep their settings in
// the same folder.
app.setName('videoskillet')

// `--mcp`: this binary is the MCP server an agent's client launches. It opens
// no window and talks to the app that is already running (mcp.cjs). Its own
// throwaway profile keeps it off the running app's.
if (process.argv.includes('--mcp')) {
  app.dock?.hide()
  app.disableHardwareAcceleration()
  app.setPath(
    'userData',
    fs.mkdtempSync(path.join(os.tmpdir(), 'videoskillet-mcp-profile-')),
  )
  require('./mcp.cjs').serve()
  return
}

const arg = name => {
  const hit = process.argv.find(a => a.startsWith(`--${name}=`))
  return hit === undefined ? null : hit.slice(name.length + 3)
}
const flag = name => process.argv.includes(`--${name}`)

const SITE = 'https://videoskillet.com/app/'
const SCHEME = 'app'
const LOCAL = `${SCHEME}://videoskillet/app/`
const dist = path.resolve(
  arg('dist') ?? path.join(__dirname, '..', '..', 'dist'),
)
const local = flag('local') || arg('dist') !== null
const start = arg('url') ?? (local ? LOCAL : SITE)
const origin = new URL(start).origin

// Google sign-in opens a Firebase popup that hands over to Google's own pages
// (`signInWithPopup` in skillet-shared). Those pages open in a window of the
// app, because the popup reports back to the page that opened it.
const SIGN_IN_HOSTS = new Set([
  'ntscjs-d4f56.firebaseapp.com',
  'accounts.google.com',
])

// The popup the page opens for the picture window (preload.cjs).
const PICTURE_FRAME = 'vs-output'

const icon = app.isPackaged
  ? path.join(process.resourcesPath, 'icon.png')
  : path.join(__dirname, '..', '..', 'public', 'icon-512.png')

// Chromium ships WebGPU off on Linux. These are the switches that turn it on
// for the dev box (docs/DEVELOPMENT.md › Chrome). macOS and Windows have it on.
if (process.platform === 'linux') {
  app.commandLine.appendSwitch('enable-unsafe-webgpu')
  app.commandLine.appendSwitch(
    'enable-features',
    'Vulkan,DefaultANGLEVulkan,VulkanFromANGLE,PulseaudioLoopbackForScreenShare',
  )
  // Chromium's Vulkan surface fails on a Wayland session, so the window runs
  // under XWayland.
  app.commandLine.appendSwitch('ozone-platform', 'x11')
}
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
// A show runs with the app behind other windows.
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-background-timer-throttling')
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')

protocol.registerSchemesAsPrivileged([
  {
    scheme: SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
      codeCache: true,
    },
  },
])

// Settings that last between launches. Everything that opens a port or sends
// the picture anywhere starts off.
const SETTINGS = path.join(app.getPath('userData'), 'desktop.json')
const DEFAULTS = {
  osc: false,
  oscPort: 9000,
  ndi: false,
  vcam: false,
}
const settings = (() => {
  try {
    return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(SETTINGS, 'utf8')) }
  } catch {
    return { ...DEFAULTS }
  }
})()
const saveSettings = () => {
  fs.mkdirSync(path.dirname(SETTINGS), { recursive: true })
  fs.writeFileSync(SETTINGS, JSON.stringify(settings, null, 2))
}
const intPort = arg('osc-port')
if (intPort !== null) settings.oscPort = Number(intPort)

// A path resolves the way the static host resolves it: a directory serves its
// index.html, and a path outside the build is a 404.
const fileFor = pathname => {
  const file = path.join(dist, decodeURIComponent(pathname))
  if (file !== dist && !file.startsWith(dist + path.sep)) return null
  const stat = fs.statSync(file, { throwIfNoEntry: false })
  if (stat === undefined) return null
  if (!stat.isDirectory()) return file
  const index = path.join(file, 'index.html')
  return fs.existsSync(index) ? index : null
}

// Whether Chromium composites in software, which leaves a WebGPU canvas blank
// (preload.cjs). The status reads as disabled until the GPU process has
// reported, so `openWindow` waits for the complete GPU info before it asks;
// without that wait the mirror came on on macOS too. The answer can also
// change once the window exists: on the Linux dev box the GPU process can
// report GPU compositing at first and fall back to software when the window's
// Vulkan surface fails. So every `gpu-info-update` asks again and tells the
// page.
// The mirror comes on at once and goes off only once GPU compositing has held
// for a second, because the Linux dev box reports it for a moment before the
// fallback, and following that flashed a blank picture.
let mirrorNow = false
let mirrorOff = null
const followMirror = () => {
  const on = mirrorWanted()
  clearTimeout(mirrorOff)
  if (on === mirrorNow) return
  const apply = () => {
    mirrorNow = on
    send('mirror', { on })
  }
  if (on) apply()
  else mirrorOff = setTimeout(() => mirrorWanted() || apply(), 1000)
}
const mirrorWanted = () => {
  if (flag('mirror')) return true
  if (flag('no-mirror')) return false
  const status = app.getGPUFeatureStatus()
  return status.gpu_compositing?.startsWith('disabled') ?? false
}

const hostOf = url => {
  try {
    return new URL(url).host
  } catch {
    return ''
  }
}
const isApp = url => {
  try {
    return new URL(url).origin === origin
  } catch {
    return false
  }
}

const offlinePage = failed =>
  `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html>
<meta name="color-scheme" content="dark">
<body style="font:15px system-ui;background:#000;color:#ccc;display:grid;place-items:center;height:100vh;margin:0">
<div>videoskillet could not reach ${new URL(failed).host}. <a style="color:#9cf" href="${failed}">Try again</a></div>`)}`

let win = null
// The picture window, and the display it was put on.
let picture = null
let pictureDisplay = null
// The utility process behind NDI and the virtual camera, and what it reports.
let outputs = null
let outputStatus = { ndi: 'off', vcam: 'off' }
let oscServer = null
let oscStatus = 'off'
let agentServer = null
// Why agents cannot connect, or undefined when they can.
let agentProblem = 'starting'

const send = (type, msg = {}, ports = []) => {
  if (win !== null && !win.isDestroyed()) {
    win.webContents.postMessage('vs:cmd', { type, ...msg }, ports)
  }
}

// The picture window. The page opens it, so the frames reach it in the same
// renderer, and this puts it fullscreen on the display that was picked.
const placePicture = () => {
  if (picture === null || pictureDisplay === null) return
  const display =
    screen.getAllDisplays().find(d => d.id === pictureDisplay) ??
    screen.getPrimaryDisplay()
  picture.setFullScreen(false)
  picture.setBounds(display.bounds)
  picture.setFullScreen(true)
}
const showPicture = displayId => {
  pictureDisplay = displayId
  if (picture === null) send('picture', { open: true })
  else placePicture()
  buildMenu()
}
const hidePicture = () => {
  send('picture', { open: false })
  picture?.close()
}

// The outputs process runs while NDI or the virtual camera is on. Each page
// load gets a new port to it, since a reload drops the old one.
const connectOutputs = () => {
  if (outputs === null) return
  const { port1, port2 } = new MessageChannelMain()
  outputs.postMessage(
    { type: 'config', ndi: settings.ndi, vcam: settings.vcam },
    [port1],
  )
  send('stream', { ndi: settings.ndi, vcam: settings.vcam }, [port2])
}
const syncOutputs = () => {
  const wanted = settings.ndi || settings.vcam
  if (wanted && outputs === null) {
    outputs = utilityProcess.fork(path.join(__dirname, 'outputs.cjs'), [], {
      serviceName: 'videoskillet outputs',
      stdio: 'inherit',
    })
    outputs.on('message', m => {
      if (m?.type === 'status') {
        outputStatus = { ndi: m.ndi, vcam: m.vcam }
        buildMenu()
      }
    })
    outputs.on('exit', () => {
      outputs = null
      outputStatus = { ndi: 'off', vcam: 'off' }
      send('stream')
      buildMenu()
    })
    connectOutputs()
  } else if (wanted) {
    outputs.postMessage({
      type: 'config',
      ndi: settings.ndi,
      vcam: settings.vcam,
    })
    send('outputs', { ndi: settings.ndi, vcam: settings.vcam })
  } else if (outputs !== null) {
    send('stream')
    outputs.kill()
    outputs = null
    outputStatus = { ndi: 'off', vcam: 'off' }
  }
  buildMenu()
}

const lanAddress = () => {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family === 'IPv4' && !a.internal) return a.address
    }
  }
  return '127.0.0.1'
}

const syncOsc = () => {
  oscServer?.close()
  oscServer = null
  oscStatus = 'off'
  if (settings.osc) {
    oscStatus = `listening on ${lanAddress()}:${settings.oscPort}`
    oscServer = osc.listen({
      port: settings.oscPort,
      onMessage: m => send('osc', { address: m.address, args: m.args }),
      onError: e => {
        oscStatus = `OSC: ${e.message}`
        console.log(`[shell] osc ${e.message}`)
        buildMenu()
      },
    })
  }
  buildMenu()
}

// The picture's rectangle in the window: the largest canvas, which is the
// engine's (or the mirror over it).
const pictureRect = () =>
  win.webContents.executeJavaScript(`(() => {
    const c = [...document.querySelectorAll('canvas')]
      .filter(c => c.offsetWidth > 0)
      .sort((a, b) => b.offsetWidth * b.offsetHeight - a.offsetWidth * a.offsetHeight)[0]
    if (c === undefined) return null
    const r = c.getBoundingClientRect()
    return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }
  })()`)

// VIDEOSKILLET_DISABLE_MCP turns the agent endpoint off, for a shared machine
// or a kiosk. Any value does except empty, 0 and false.
const mcpDisabled = () => {
  const v = process.env.VIDEOSKILLET_DISABLE_MCP
  return v !== undefined && !['', '0', 'false'].includes(v.trim().toLowerCase())
}

// What an MCP client launches. A package names its own binary with --mcp;
// inside an AppImage the binary sits in a mount that goes away when the app
// quits, so the AppImage file itself is named. A source checkout runs mcp.cjs
// with node.
const mcpLaunch = () => {
  if (!app.isPackaged) {
    return { command: 'node', args: [path.join(__dirname, 'mcp.cjs')] }
  }
  const appDir = process.env.APPDIR?.replace(/\/+$/, '')
  const appImage =
    appDir !== undefined && process.execPath.startsWith(`${appDir}/`)
      ? process.env.APPIMAGE
      : undefined
  return { command: appImage ?? process.execPath, args: ['--mcp'] }
}

// What the Connect an AI agent dialog shows (src/ui/desktopShell.ts).
const agentSetup = () => {
  const launch = mcpLaunch()
  return {
    claudeCommand: `claude mcp add videoskillet -s user -- ${[
      launch.command,
      ...launch.args,
    ]
      .map(part => JSON.stringify(part))
      .join(' ')}`,
    configJson: JSON.stringify(
      { mcpServers: { videoskillet: launch } },
      null,
      2,
    ),
    problem: agentProblem,
  }
}

const startAgent = async () => {
  if (mcpDisabled()) {
    agentProblem = `Agents are off because VIDEOSKILLET_DISABLE_MCP=${process.env.VIDEOSKILLET_DISABLE_MCP}. Unset it and reopen the app.`
    return
  }
  agentServer = await agent.start({
    page: code => {
      if (win === null) throw new Error('the app window is closed')
      return win.webContents.executeJavaScript(code, true)
    },
    snapshot: async width => {
      if (win === null) throw new Error('the app window is closed')
      const rect = await pictureRect()
      const shot = await win.webContents.capturePage(rect ?? undefined)
      const size = shot.getSize()
      const scaled =
        size.width > width ? shot.resize({ width, quality: 'good' }) : shot
      return scaled.toPNG().toString('base64')
    },
  })
  agentProblem = agentServer.problem
}

// Opens the app's own Connect an AI agent dialog. A page from before the
// dialog knew the desktop route leaves the event uncancelled, and then the
// command goes to the clipboard with a note.
const connectAgent = async () => {
  if (win === null) return
  const handled = await win.webContents
    .executeJavaScript(
      `!window.dispatchEvent(new Event('vs:connect-agent', { cancelable: true }))`,
    )
    .catch(() => false)
  if (!handled) {
    clipboard.writeText(agentSetup().claudeCommand)
    void dialog.showMessageBox(win, {
      message: 'The Claude Code command is on the clipboard.',
      detail: `${agentSetup().claudeCommand}\n\nRun it once in a terminal, then ask Claude Code for the picture you want while this app is open.`,
    })
  }
}

function buildMenu() {
  const toggle = (key, apply) => () => {
    settings[key] = !settings[key]
    saveSettings()
    apply()
  }
  const displays = screen.getAllDisplays()
  const template = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    {
      label: 'Picture',
      submenu: [
        ...displays.map((d, i) => ({
          label: `Fullscreen on display ${i + 1} (${d.size.width}x${d.size.height})`,
          type: 'radio',
          checked: picture !== null && pictureDisplay === d.id,
          click: () => showPicture(d.id),
        })),
        {
          label: 'Close the picture window',
          enabled: picture !== null,
          click: hidePicture,
        },
        { type: 'separator' },
        {
          label: 'Send over NDI',
          type: 'checkbox',
          checked: settings.ndi,
          click: toggle('ndi', syncOutputs),
        },
        { label: `NDI: ${outputStatus.ndi}`, enabled: false },
        ...(process.platform === 'linux'
          ? [
              {
                label: 'Send to the virtual camera',
                type: 'checkbox',
                checked: settings.vcam,
                click: toggle('vcam', syncOutputs),
              },
              { label: `Camera: ${outputStatus.vcam}`, enabled: false },
            ]
          : []),
      ],
    },
    {
      label: 'Control',
      submenu: [
        {
          label: `Listen for OSC on port ${settings.oscPort}`,
          type: 'checkbox',
          checked: settings.osc,
          click: toggle('osc', syncOsc),
        },
        { label: `OSC: ${oscStatus}`, enabled: false },
        { type: 'separator' },
        {
          label: 'Connect an AI agent…',
          click: () => void connectAgent(),
        },
        {
          label: `Agents: ${agentProblem === undefined ? 'ready' : agentProblem}`,
          enabled: false,
        },
        {
          label: 'OSC addresses…',
          click: () =>
            void shell.openExternal(
              'https://github.com/cmdcolin/videoskillet/blob/main/scripts/desktop/README.md#osc',
            ),
        },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'togglefullscreen' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'toggleDevTools' },
      ],
    },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

const openWindow = async () => {
  await app.getGPUInfo('complete').catch(() => {})
  mirrorNow = mirrorWanted()
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    backgroundColor: '#000',
    title: 'videoskillet',
    icon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      backgroundThrottling: false,
      additionalArguments: [
        `--vs-mirror=${mirrorNow ? '1' : '0'}`,
        `--vs-agent=${encodeURIComponent(JSON.stringify(agentSetup()))}`,
      ],
    },
  })
  // The app's own pages, the sign-in popup and the picture window stay in the
  // app. Every other link opens in the system browser.
  win.webContents.setWindowOpenHandler(({ url, frameName }) => {
    if (frameName === PICTURE_FRAME) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          title: 'videoskillet picture',
          backgroundColor: '#000',
          frame: false,
          icon,
          webPreferences: { backgroundThrottling: false },
        },
      }
    }
    if (isApp(url) || SIGN_IN_HOSTS.has(hostOf(url))) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: { autoHideMenuBar: true, icon },
      }
    }
    void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('did-create-window', (child, { frameName }) => {
    if (frameName !== PICTURE_FRAME) return
    picture = child
    child.setMenuBarVisibility(false)
    placePicture()
    // Escape takes the picture down, from the projector as well.
    child.webContents.on('before-input-event', (_e, input) => {
      if (input.type === 'keyDown' && input.key === 'Escape') child.close()
    })
    child.on('closed', () => {
      picture = null
      buildMenu()
    })
    buildMenu()
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (!isApp(url) && !url.startsWith('data:')) {
      e.preventDefault()
      void shell.openExternal(url)
    }
  })
  // No network and nothing in the service worker's cache yet: the first launch
  // offline.
  win.webContents.on('did-fail-load', (_e, code, _desc, url, isMainFrame) => {
    if (isMainFrame && code !== -3 && isApp(url))
      void win.loadURL(offlinePage(url))
  })
  // A reload drops the page's end of the outputs port and the picture window.
  win.webContents.on('did-finish-load', () => {
    // A reload runs the preload with the value the window was made with.
    send('mirror', { on: mirrorNow })
    connectOutputs()
    if (picture !== null && !picture.isDestroyed()) picture.close()
  })
  win.webContents.on('console-message', e => {
    if (e.level === 'error' || e.message.startsWith('[shell]'))
      console.log(`[page] ${e.message.slice(0, 400)}`)
  })
  // The picture window goes with the app's window.
  win.on('closed', () => {
    win = null
    app.quit()
  })
  await win.loadURL(start).catch(() => {})
}

app.whenReady().then(async () => {
  if (local) {
    if (!fs.existsSync(path.join(dist, 'app', 'index.html'))) {
      console.error(`[shell] no build at ${dist}: run \`pnpm build\` first`)
      app.exit(1)
      return
    }
    protocol.handle(SCHEME, req => {
      const file = fileFor(new URL(req.url).pathname)
      return file === null
        ? new Response('not found', { status: 404 })
        : net.fetch(pathToFileURL(file).toString())
    })
  }
  // The app's own origin gets what it asks for (the camera, the microphone,
  // MIDI, the clipboard); any other page loaded in a window gets nothing.
  const allowed = url => isApp(url)
  session.defaultSession.setPermissionRequestHandler(
    (wc, _permission, done, details) =>
      done(allowed(details.requestingUrl ?? wc.getURL())),
  )
  session.defaultSession.setPermissionCheckHandler(
    (_wc, _permission, requestingOrigin) => allowed(requestingOrigin),
  )
  // What the machine is playing, without the browser's share picker: the
  // app's "system" sound input asks for a screen share only for its audio,
  // and stops the picture the moment it lands (audiostate.ts › enableSystem).
  session.defaultSession.setDisplayMediaRequestHandler(
    (_request, done) => {
      desktopCapturer
        .getSources({ types: ['screen'] })
        .then(sources => done({ video: sources[0], audio: 'loopback' }))
        .catch(() => done({}))
    },
    { useSystemPicker: false },
  )
  screen.on('display-added', buildMenu)
  screen.on('display-removed', buildMenu)
  buildMenu()
  syncOsc()
  await startAgent()
  buildMenu()
  syncOutputs()
  await openWindow()
  console.log(
    `[shell] electron ${process.versions.electron}, ${start}, compositing ${app.getGPUFeatureStatus().gpu_compositing}, webgpu ${app.getGPUFeatureStatus().webgpu}`,
  )
  const run = arg('run')
  if (run !== null) {
    try {
      await require(path.resolve(run))({
        app,
        win,
        arg,
        flag,
        showPicture,
        settings,
        syncOsc,
        syncOutputs,
        outputStatus: () => outputStatus,
      })
    } catch (e) {
      console.log('[shell] run failed', e)
    }
    app.exit(0)
  }
})

app.on('window-all-closed', () => app.quit())
app.on('gpu-info-update', followMirror)
// The socket goes with the app, so mcp.cjs reports the app closed.
app.on('will-quit', () => agentServer?.close())
