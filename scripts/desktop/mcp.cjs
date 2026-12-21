#!/usr/bin/env node
// An MCP server over stdio that drives the running desktop app, for Claude
// Code or any other MCP client. The app's own binary runs it with --mcp
// (main.cjs), and a source checkout runs it with node:
//
//   claude mcp add videoskillet -s user -- "/path/to/videoskillet" --mcp
//   claude mcp add videoskillet -s user -- node scripts/desktop/mcp.cjs
//
// The app's Connect an AI agent dialog shows the exact line for its install.
// Each tool posts to the app's endpoint (agent.cjs) over the per-user socket
// (socket.cjs), looked up on every call, so the app can restart underneath it.

const http = require('node:http')
const readline = require('node:readline')

const { clientPaths } = require('./socket.cjs')

const post = (socketPath, body) =>
  new Promise((resolve, reject) => {
    const req = http.request(
      {
        socketPath,
        path: '/call',
        method: 'POST',
        headers: { 'content-type': 'application/json' },
      },
      res => {
        let text = ''
        res.on('data', d => {
          text += d
        })
        res.on('end', () => {
          try {
            resolve(JSON.parse(text))
          } catch (e) {
            reject(e)
          }
        })
      },
    )
    req.on('error', reject)
    req.end(body)
  })

const call = async (verb, args = {}) => {
  const body = JSON.stringify({ verb, args })
  for (const socketPath of clientPaths()) {
    const answer = await post(socketPath, body).catch(() => null)
    if (answer === null) continue
    if (!answer.ok) throw new Error(answer.error)
    return answer.result
  }
  throw new Error(
    'videoskillet is not open: start the desktop app and keep it running while you work',
  )
}

const INSTRUCTIONS = `These tools drive videoskillet, a real-time NTSC signal-path simulator, running as a desktop app. A board is the whole look: sources, every control, and the modulation bay.
- Look before and after a change with videoskillet_snapshot; the picture is what matters.
- videoskillet_read_board describes the board as text, including a link that rebuilds it.
- videoskillet_set_controls changes some controls and leaves the rest; videoskillet_list_controls gives each key, its range and its value now.
- videoskillet_apply_board lands a whole board from a link such as '#preset=vhs&set=noiseIre:9&mod=', a bare query, or a board text. Controls the link does not name go back to stock. videoskillet_list_demos gives curated boards to start from.
- videoskillet_run_js evaluates JavaScript in the app's page for anything else: window.vf is the engine, window.vfBoard the board, and on a lab page window.vfLab (call window.vfLab.help()). The guide for agents is https://videoskillet.com/guide/ai-usage/.`

const TOOLS = [
  {
    name: 'videoskillet_snapshot',
    description: 'A picture of what the app shows now, as a PNG.',
    inputSchema: {
      type: 'object',
      properties: {
        width: {
          type: 'number',
          description: 'Width in pixels, default 640.',
        },
      },
    },
    run: async args => {
      const data = await call('snapshot', args)
      return [{ type: 'image', data, mimeType: 'image/png' }]
    },
  },
  {
    name: 'videoskillet_read_board',
    description:
      'The board as text: the preset, the sources, every control moved from stock, the motion, and a link that rebuilds it.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => [{ type: 'text', text: await call('read') }],
  },
  {
    name: 'videoskillet_apply_board',
    description:
      'Land a whole board in one undoable step, from a link, a bare query or a board text. Returns the keys it did not know.',
    inputSchema: {
      type: 'object',
      properties: { link: { type: 'string' } },
      required: ['link'],
    },
    run: async args => [
      { type: 'text', text: JSON.stringify(await call('apply', args)) },
    ],
  },
  {
    name: 'videoskillet_set_controls',
    description:
      'Set some controls by key, such as {"noiseIre": 9}. Values clamp to the range; the rest of the board stays. Returns what was applied, clamped and rejected.',
    inputSchema: {
      type: 'object',
      properties: {
        controls: { type: 'object', additionalProperties: { type: 'number' } },
      },
      required: ['controls'],
    },
    run: async args => [
      { type: 'text', text: JSON.stringify(await call('set', args)) },
    ],
  },
  {
    name: 'videoskillet_list_controls',
    description:
      'Every control: key, label, min, max, step, and its value now.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => [
      { type: 'text', text: JSON.stringify(await call('controls')) },
    ],
  },
  {
    name: 'videoskillet_list_demos',
    description:
      'The gallery demos, each with a name, what it shows and a link for videoskillet_apply_board.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => [
      { type: 'text', text: JSON.stringify(await call('demos')) },
    ],
  },
  {
    name: 'videoskillet_run_js',
    description:
      "Evaluate JavaScript in the app's page and return its value (a promise is awaited). window.vf, window.vfBoard and window.vfLab are the APIs.",
    inputSchema: {
      type: 'object',
      properties: { code: { type: 'string' } },
      required: ['code'],
    },
    run: async args => {
      const result = await call('run', args)
      return [
        {
          type: 'text',
          text:
            result === undefined
              ? 'undefined'
              : JSON.stringify(result, null, 1),
        },
      ]
    },
  },
]

const write = msg => process.stdout.write(`${JSON.stringify(msg)}\n`)

const handle = async msg => {
  const { id, method, params } = msg
  if (id === undefined) return
  try {
    if (method === 'initialize') {
      write({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: params?.protocolVersion ?? '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'videoskillet', version: '0.1.0' },
          instructions: INSTRUCTIONS,
        },
      })
    } else if (method === 'tools/list') {
      write({
        jsonrpc: '2.0',
        id,
        result: {
          tools: TOOLS.map(({ name, description, inputSchema }) => ({
            name,
            description,
            inputSchema,
          })),
        },
      })
    } else if (method === 'tools/call') {
      const tool = TOOLS.find(t => t.name === params?.name)
      if (tool === undefined) throw new Error(`no tool ${params?.name}`)
      try {
        const content = await tool.run(params.arguments ?? {})
        write({ jsonrpc: '2.0', id, result: { content } })
      } catch (e) {
        write({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: e.message }],
            isError: true,
          },
        })
      }
    } else if (method === 'ping') {
      write({ jsonrpc: '2.0', id, result: {} })
    } else {
      write({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `no method ${method}` },
      })
    }
  } catch (e) {
    write({ jsonrpc: '2.0', id, error: { code: -32603, message: e.message } })
  }
}

// Reads requests from stdin until the client closes it, then exits.
const serve = () => {
  readline
    .createInterface({ input: process.stdin })
    .on('line', line => {
      if (line.trim() === '') return
      try {
        void handle(JSON.parse(line))
      } catch {
        write({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: 'parse error' },
        })
      }
    })
    .on('close', () => process.exit(0))
}

module.exports = { serve }

if (require.main === module) serve()
