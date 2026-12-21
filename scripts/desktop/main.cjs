// Spike: the web app in an Electron window.
//
//   pnpm build && cd scripts/desktop && npm install && npm start
//   npm start -- --url=http://localhost:5199/app/   # against `pnpm dev`
//
// The built site in dist/ is served from app://videoskillet/, which gives the
// app one origin from launch to launch, so its saved state persists.
//
// --dist=<dir> serves another build. --mirror and --no-mirror force the 2D
// mirror on or off (preload.cjs); by default it is on when Chromium reports
// software compositing.

const { app, BrowserWindow, net, protocol, shell } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const arg = name => {
  const hit = process.argv.find(a => a.startsWith(`--${name}=`))
  return hit === undefined ? null : hit.slice(name.length + 3)
}
const flag = name => process.argv.includes(`--${name}`)

const SCHEME = 'app'
const HOST = 'videoskillet'
const ORIGIN = `${SCHEME}://${HOST}`
// A packaged app carries the build in its resources (package.json › build).
const dist = path.resolve(
  arg('dist') ??
    (app.isPackaged
      ? path.join(process.resourcesPath, 'dist')
      : path.join(__dirname, '..', '..', 'dist')),
)
const start = arg('url') ?? `${ORIGIN}/app/`

// Chromium ships WebGPU off on Linux. These are the switches that turn it on
// for the dev box (docs/DEVELOPMENT.md › Chrome). macOS and Windows have it on.
if (process.platform === 'linux') {
  app.commandLine.appendSwitch('enable-unsafe-webgpu')
  app.commandLine.appendSwitch(
    'enable-features',
    'Vulkan,DefaultANGLEVulkan,VulkanFromANGLE',
  )
  // Chromium's Vulkan surface fails on a Wayland session, so the window runs
  // under XWayland.
  app.commandLine.appendSwitch('ozone-platform', 'x11')
}
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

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

const mirrorWanted = () => {
  if (flag('mirror')) return true
  if (flag('no-mirror')) return false
  const status = app.getGPUFeatureStatus()
  return status.gpu_compositing?.startsWith('disabled') ?? false
}

const openWindow = async () => {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    backgroundColor: '#000',
    title: 'videoskillet',
    icon: path.join(dist, 'icon-512.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      backgroundThrottling: false,
      additionalArguments: [`--vs-mirror=${mirrorWanted() ? '1' : '0'}`],
    },
  })
  // Links out of the app open in the system browser.
  const internal = url =>
    url.startsWith(`${ORIGIN}/`) ||
    (arg('url') !== null && url.startsWith(new URL(start).origin))
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!internal(url)) void shell.openExternal(url)
    return { action: internal(url) ? 'allow' : 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (!internal(url)) {
      e.preventDefault()
      void shell.openExternal(url)
    }
  })
  win.webContents.on('console-message', e => {
    if (e.level === 'error' || e.message.startsWith('[shell]'))
      console.log(`[page] ${e.message.slice(0, 400)}`)
  })
  await win.loadURL(start)
  return win
}

app.whenReady().then(async () => {
  if (
    !fs.existsSync(path.join(dist, 'app', 'index.html')) &&
    arg('url') === null
  ) {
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
  const win = await openWindow()
  console.log(
    `[shell] electron ${process.versions.electron}, compositing ${app.getGPUFeatureStatus().gpu_compositing}, webgpu ${app.getGPUFeatureStatus().webgpu}`,
  )
  const run = arg('run')
  if (run !== null) {
    try {
      await require(path.resolve(run))({ app, win, arg, flag })
    } catch (e) {
      console.log('[shell] run failed', e)
    }
    app.exit(0)
  }
})

app.on('window-all-closed', () => app.quit())
