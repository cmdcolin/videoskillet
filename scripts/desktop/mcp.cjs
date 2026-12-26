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

const INSTRUCTIONS = `These tools drive videoskillet, a real-time NTSC signal-path simulator, running as a desktop app. A board is the whole look: sources, every control, and the routings that move them.
- Start with videoskillet_state, and videoskillet_find to turn plain words into controls and presets.
- videoskillet_set_controls and videoskillet_route change some of the board; videoskillet_apply_board lands a whole one from a link such as '#preset=vhs&set=noiseIre:9&mod=tbStickNs:hit:1:0.5'. videoskillet_undo takes back the last of these. Read \`problems\` in each answer: it names what did not land and the nearest valid choice.
- videoskillet_measure says whether the picture is black, grey, still or moving, and whether it follows the beat. videoskillet_snapshot shows it. Look at a snapshot before calling a picture done.
- videoskillet_run_js reaches everything else: window.vfBoard.help() lists the board's verbs, and window.vfLab.help() the lab's. The guide for agents is https://videoskillet.com/guide/ai/.`

const text = value => [{ type: 'text', text: JSON.stringify(value) }]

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
    name: 'videoskillet_state',
    description:
      'The board now as JSON: preset, sources, every control off stock, every routing running, the sound, problems such as a clip that did not load, and the link that rebuilds it.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => text(await call('state')),
  },
  {
    name: 'videoskillet_find',
    description:
      'Search the controls and presets by plain words, such as "tape tear" or "picture rolls". Returns each control with its key, range, value and what it waits for, and each preset with its link.',
    inputSchema: {
      type: 'object',
      properties: {
        words: { type: 'string' },
        limit: { type: 'number', description: 'Most of each, default 6.' },
      },
      required: ['words'],
    },
    run: async args => text(await call('find', args)),
  },
  {
    name: 'videoskillet_route',
    description:
      'Drive controls from a source: {"tbStickNs": {"source": "hit", "depth": 0.5}}, or null to pull one. hit follows each kick, level the loudness; sine, triangle, walk, smooth, hold and lorenz run at rateHz. Depth is a share of the slider, 0 to 1. The rest of the board stays.',
    inputSchema: {
      type: 'object',
      properties: { routings: { type: 'object' } },
      required: ['routings'],
    },
    run: async args => text(await call('route', args)),
  },
  {
    name: 'videoskillet_undo',
    description:
      'Take back the last change to the board, and return the board it left.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => text(await call('undo')),
  },
  {
    name: 'videoskillet_measure',
    description:
      'Watch the picture for some seconds and say in numbers and a sentence whether it is black, grey, still or moving, and how many of the kicks moved it. Give a beat at least 4 seconds.',
    inputSchema: {
      type: 'object',
      properties: {
        seconds: { type: 'number', description: 'Up to 15, default 3.' },
      },
    },
    run: async args => text(await call('measure', args)),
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
      'Land a whole board in one undoable step, from a link, a bare query or a board text. Returns the problems: what it did not know, and the nearest valid choice.',
    inputSchema: {
      type: 'object',
      properties: {
        link: { type: 'string' },
        arrive: {
          type: 'string',
          enum: ['morph', 'tracking', 'roll', 'collapse', 'shuttle', 'dub'],
          description:
            'How the board arrives, a cut when left out. morph slides the controls there; the rest are faults that break the picture and hide the cut.',
        },
        seconds: {
          type: 'number',
          description: 'How long a morph takes, default 1.',
        },
      },
      required: ['link'],
    },
    run: async args => [
      { type: 'text', text: JSON.stringify(await call('apply', args)) },
    ],
  },
  {
    name: 'videoskillet_set_controls',
    description:
      'Set some controls by key, such as {"noiseIre": 9}. Values clamp to the range; the rest of the board stays. Returns what was applied, clamped and rejected, and problems, which also names a control that waits for another.',
    inputSchema: {
      type: 'object',
      properties: {
        controls: {
          type: 'object',
          additionalProperties: { type: ['number', 'string'] },
        },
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
