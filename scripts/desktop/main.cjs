// Spike: the web app in an Electron window.
//
//   cd scripts/desktop && npm install && npm start
//
// The shell loads the live site, so every deploy reaches it without a new
// shell, and the site's service worker keeps the app opening offline once it
// has loaded. The shell itself needs a release only for an Electron upgrade or
// a change in this file.
//
// --url=<url> loads another server, such as `pnpm dev` at
// http://localhost:5199/app/. --local serves the repo's dist/ (or --dist=<dir>)
// from app://videoskillet/, for a build that has not been deployed.
// --mirror and --no-mirror force the 2D mirror on or off (preload.cjs); by
// default it is on when Chromium reports software compositing.

const {
  app,
  BrowserWindow,
  net,
  protocol,
  session,
  shell,
} = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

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

const icon = app.isPackaged
  ? path.join(process.resourcesPath, 'icon.png')
  : path.join(__dirname, '..', '..', 'public', 'icon-512.png')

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

const openWindow = async () => {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    backgroundColor: '#000',
    title: 'videoskillet',
    icon,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      backgroundThrottling: false,
      additionalArguments: [`--vs-mirror=${mirrorWanted() ? '1' : '0'}`],
    },
  })
  // The app's own pages and the sign-in popup stay in the app. Every other
  // link opens in the system browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isApp(url) || SIGN_IN_HOSTS.has(hostOf(url))) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: { autoHideMenuBar: true, icon },
      }
    }
    void shell.openExternal(url)
    return { action: 'deny' }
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
  win.webContents.on('console-message', e => {
    if (e.level === 'error' || e.message.startsWith('[shell]'))
      console.log(`[page] ${e.message.slice(0, 400)}`)
  })
  await win.loadURL(start).catch(() => {})
  return win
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
  const win = await openWindow()
  console.log(
    `[shell] electron ${process.versions.electron}, ${start}, compositing ${app.getGPUFeatureStatus().gpu_compositing}, webgpu ${app.getGPUFeatureStatus().webgpu}`,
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
