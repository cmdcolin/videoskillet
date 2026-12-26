// The endpoint an agent outside the app drives it through: Claude Code or
// another MCP client by way of mcp.cjs. HTTP over the per-user socket in
// socket.cjs, so only processes running as this user reach it, and no port is
// open to a web page or the network.
//
//   POST /call  {"verb": "...", "args": {...}}  ->  {"ok": true, "result": ...}
//
// Verbs: help, read, state, find {words, limit}, apply {link, arrive, seconds},
// set {controls}, route {routings}, undo, measure {seconds}, controls, demos, snapshot {width},
// run {code}. `run` evaluates JavaScript in the app's page, which
// reaches all of window.vf, window.vfBoard and window.vfLab.

const fs = require('node:fs')
const http = require('node:http')
const net = require('node:net')

const { serverPath } = require('./socket.cjs')

// `page(code)` runs JavaScript in the app's page and resolves with its value;
// `snapshot(width)` resolves with a PNG of the picture as base64.
const verbs = ({ page, snapshot }) => {
  // A thrown error comes back with its message rather than Electron's generic
  // "Script failed to execute".
  const asked = expression =>
    page(`(async () => {
      try {
        return { ok: true, value: await (${expression}) }
      } catch (e) {
        return { ok: false, error: String(e?.stack ?? e), message: e?.message }
      }
    })()`)
  // One verb of the page's board, with its arguments as data. The page can be
  // an older videoskillet than the app, or the lab.
  const board = async (verb, ...args) => {
    const r = await asked(`(() => {
      const board = window.vfBoard ?? window.vfLab
      if (typeof board?.${verb} !== 'function')
        throw new Error('This page has no ${verb}: it is still loading, or it is an older videoskillet.')
      return board.${verb}(...JSON.parse(${JSON.stringify(JSON.stringify(args))}))
    })()`)
    if (!r.ok) throw new Error(r.message ?? r.error)
    return r.value
  }
  return {
    help: () => board('help'),
    read: () => board('read'),
    state: () => board('state'),
    find: ({ words, limit }) => board('find', String(words ?? ''), limit),
    apply: ({ link, arrive, seconds }) =>
      arrive === undefined
        ? board('apply', String(link))
        : board(
            'arrive',
            String(link),
            arrive,
            ...(seconds === undefined ? [] : [seconds]),
          ),
    // A page from before the board's own `set` still takes controls.
    set: async ({ controls }) =>
      (await page(`typeof window.vfBoard?.set === 'function'`)) ||
      (await page(`window.vfBoard === undefined`))
        ? board('set', controls ?? {})
        : page(
            `window.vf.applyControls(JSON.parse(${JSON.stringify(JSON.stringify(controls ?? {}))}))`,
          ),
    route: ({ routings }) => board('route', routings ?? {}),
    undo: () => board('undo'),
    measure: ({ seconds }) => board('measure', Number(seconds) || 3),
    controls: () =>
      page(`(() => {
        const now = window.vf.getControls()
        return window.vfBoard.controls().map(c => ({ ...c, value: now[c.key] }))
      })()`),
    demos: () => board('demos'),
    snapshot: ({ width }) => snapshot(Number(width) || 640),
    // The code runs through an indirect eval, so a statement list works.
    run: async ({ code }) => {
      const r = await asked(`(0, eval)(${JSON.stringify(String(code))})`)
      if (!r.ok) throw new Error(r.error)
      return r.value
    },
  }
}

// Whether something already answers on the socket: a second copy of the app.
const answers = file =>
  new Promise(resolve => {
    const c = net.connect(file)
    c.on('connect', () => {
      c.destroy()
      resolve(true)
    })
    c.on('error', () => resolve(false))
  })

// Serves until `close`. Resolves with `problem` set when it cannot serve.
const start = async ({ page, snapshot }) => {
  let file
  try {
    file = serverPath()
  } catch (e) {
    return { problem: e.message, close: () => {} }
  }
  if (process.platform !== 'win32' && fs.existsSync(file)) {
    if (await answers(file)) {
      return {
        problem:
          'Another videoskillet window is serving agents. Close it and reopen this one to take over.',
        close: () => {},
      }
    }
    fs.rmSync(file, { force: true })
  }
  const table = verbs({ page, snapshot })
  const server = http.createServer((req, res) => {
    const reply = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    if (req.method !== 'POST' || req.url !== '/call') {
      reply(404, { ok: false, error: 'POST /call' })
      return
    }
    let body = ''
    req.on('data', d => {
      body += d
    })
    req.on('end', async () => {
      try {
        const { verb, args } = JSON.parse(body)
        const fn = Object.hasOwn(table, verb) ? table[verb] : undefined
        if (fn === undefined) {
          reply(400, { ok: false, error: `no verb ${verb}` })
          return
        }
        reply(200, { ok: true, result: (await fn(args ?? {})) ?? null })
      } catch (e) {
        reply(200, { ok: false, error: e?.message ?? String(e) })
      }
    })
  })
  const problem = await new Promise(resolve => {
    server.once('error', e =>
      resolve(`The agent socket did not open: ${e.message}`),
    )
    server.listen(file, () => resolve(undefined))
  })
  return {
    problem,
    close: () => {
      server.close()
      if (process.platform !== 'win32') fs.rmSync(file, { force: true })
    },
  }
}

module.exports = { start, verbs }
