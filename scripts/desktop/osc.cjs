// OSC over UDP: a parser for messages and bundles, and a server that hands
// each message to a callback. Covers the argument types control surfaces send
// (int, float, string, double, int64, true, false, nil), which is all of
// TouchOSC, Lemur, Open Stage Control, TouchDesigner and Resolume.

const dgram = require('node:dgram')

const pad4 = n => (n + 3) & ~3

const readString = (buf, at) => {
  const end = buf.indexOf(0, at)
  if (end === -1) throw new Error('unterminated string')
  return [buf.toString('utf8', at, end), pad4(end + 1)]
}

const readMessage = (buf, out) => {
  const [address, afterAddress] = readString(buf, 0)
  if (afterAddress >= buf.length) {
    out.push({ address, args: [] })
    return
  }
  const [tags, afterTags] = readString(buf, afterAddress)
  if (!tags.startsWith(',')) throw new Error('no type tags')
  const args = []
  let at = afterTags
  for (const t of tags.slice(1)) {
    if (t === 'i') {
      args.push(buf.readInt32BE(at))
      at += 4
    } else if (t === 'f') {
      args.push(buf.readFloatBE(at))
      at += 4
    } else if (t === 's' || t === 'S') {
      const [s, next] = readString(buf, at)
      args.push(s)
      at = next
    } else if (t === 'd') {
      args.push(buf.readDoubleBE(at))
      at += 8
    } else if (t === 'h') {
      args.push(Number(buf.readBigInt64BE(at)))
      at += 8
    } else if (t === 'T') args.push(true)
    else if (t === 'F') args.push(false)
    else if (t === 'N') args.push(null)
    else throw new Error(`type tag ${t} is not handled`)
  }
  out.push({ address, args })
}

// Every message in a packet, with the messages of a bundle in order. Timetags
// are ignored: a message plays when it arrives.
const parse = (buf, out = []) => {
  if (buf.toString('utf8', 0, 8) === '#bundle\0') {
    let at = 16
    while (at + 4 <= buf.length) {
      const size = buf.readInt32BE(at)
      parse(buf.subarray(at + 4, at + 4 + size), out)
      at += 4 + size
    }
  } else {
    readMessage(buf, out)
  }
  return out
}

const encodeString = s => {
  const b = Buffer.from(`${s}\0`, 'utf8')
  return Buffer.concat([b, Buffer.alloc(pad4(b.length) - b.length)])
}

// One message, for tests and for sending replies.
const encode = (address, args = []) => {
  const tags = args.map(a =>
    typeof a === 'string' ? 's' : Number.isInteger(a) ? 'i' : 'f',
  )
  const parts = args.map(a => {
    if (typeof a === 'string') return encodeString(a)
    const b = Buffer.alloc(4)
    if (Number.isInteger(a)) b.writeInt32BE(a)
    else b.writeFloatBE(a)
    return b
  })
  return Buffer.concat([
    encodeString(address),
    encodeString(`,${tags.join('')}`),
    ...parts,
  ])
}

// Listens on every interface, so a phone or a second machine on the network
// reaches it. `onMessage` gets each message; `onError` gets a bad packet or a
// port that is taken.
const listen = ({ port, onMessage, onError }) => {
  const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true })
  socket.on('message', buf => {
    try {
      for (const m of parse(buf)) onMessage(m)
    } catch (e) {
      onError(e)
    }
  })
  socket.on('error', onError)
  socket.bind(port)
  return { close: () => socket.close() }
}

module.exports = { parse, encode, listen }
