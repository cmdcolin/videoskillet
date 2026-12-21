// A local endpoint an agent outside the app drives it through: Claude Code by
// way of mcp.cjs, or anything that can POST JSON.
//
// It listens on 127.0.0.1 only, and every request carries the token from
// agent.json, which the shell writes with the port when the endpoint starts.
// The token is what keeps a web page in a browser on the same machine from
// posting to it.
//
//   POST /call  {"verb": "...", "args": {...}}  ->  {"ok": true, "result": ...}
//
// Verbs: read, apply {link}, set {controls}, controls, demos, snapshot
// {width}, run {code}. `run` evaluates JavaScript in the app's page, which
// reaches all of window.vf, window.vfBoard and window.vfLab.

const crypto = require('node:crypto')
const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')

// One place for the token file whatever the build is called, so mcp.cjs finds
// it without knowing whether the shell runs from source or packaged.
const agentFile = appData => path.join(appData, 'videoskillet', 'agent.json')

// `page(code)` runs JavaScript in the app's page and resolves with its value;
// `snapshot(width)` resolves with a PNG of the picture as base64.
const verbs = ({ page, snapshot }) => ({
  read: () => page('window.vfBoard.read()'),
  apply: ({ link }) =>
    page(`window.vfBoard.apply(${JSON.stringify(String(link))})`),
  set: ({ controls }) =>
    page(`window.vf.applyControls(${JSON.stringify(controls ?? {})})`),
  controls: () =>
    page(`(() => {
      const now = window.vf.getControls()
      return window.vfBoard.controls().map(c => ({ ...c, value: now[c.key] }))
    })()`),
  demos: () => page('window.vfBoard.demos()'),
  snapshot: ({ width }) => snapshot(Number(width) || 640),
  // The code runs through an indirect eval, so a statement list works and a
  // thrown error comes back with its message rather than Electron's generic
  // "Script failed to execute".
  run: async ({ code }) => {
    const r = await page(`(async () => {
      try {
        return { ok: true, value: await (0, eval)(${JSON.stringify(String(code))}) }
      } catch (e) {
        return { ok: false, error: String(e?.stack ?? e) }
      }
    })()`)
    if (!r.ok) throw new Error(r.error)
    return r.value
  },
})

const start = ({ port, appData, page, snapshot, onError }) => {
  const token = crypto.randomBytes(24).toString('hex')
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
    if (req.headers.authorization !== `Bearer ${token}`) {
      reply(401, { ok: false, error: 'bad token' })
      return
    }
    let body = ''
    req.on('data', d => {
      body += d
    })
    req.on('end', async () => {
      try {
        const { verb, args } = JSON.parse(body)
        const fn = table[verb]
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
  server.on('error', onError)
  const file = agentFile(appData)
  server.listen(port, '127.0.0.1', () => {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(
      file,
      JSON.stringify({ url: `http://127.0.0.1:${port}/call`, token }),
      { mode: 0o600 },
    )
  })
  return {
    close: () => {
      server.close()
      fs.rmSync(file, { force: true })
    },
  }
}

module.exports = { start, agentFile }
